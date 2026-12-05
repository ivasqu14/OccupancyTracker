const crypto = require("crypto");
const { BlobServiceClient } = require("@azure/storage-blob");

const CONTAINER_NAME = "images";
const QR_CONTAINER_NAME = "spot-qrs";
let containerPromise;
let qrContainerPromise;

async function getImagesContainer() {
  if (!containerPromise) {
    containerPromise = (async () => {
      const connectionString = process.env.StorageConnection;
      if (!connectionString) throw new Error("StorageConnection app setting is missing.");
      const service = BlobServiceClient.fromConnectionString(connectionString);
      const container = service.getContainerClient(CONTAINER_NAME);
      // Public blob reads let the app display photos with a normal <img> URL.
      // Do not upload private or sensitive images to this prototype container.
      await container.createIfNotExists({ access: "blob" });
      return container;
    })().catch((error) => {
      containerPromise = null;
      throw error;
    });
  }
  return containerPromise;
}

async function uploadImage(contentType, bytes) {
  const container = await getImagesContainer();
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp" }[contentType];
  const blobName = `post-${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const blob = container.getBlockBlobClient(blobName);
  await blob.uploadData(bytes, { blobHTTPHeaders: { blobContentType: contentType } });
  return { url: blob.url, blobName };
}

async function isOurImageUrl(url) {
  if (typeof url !== "string") return false;
  const container = await getImagesContainer();
  return url.startsWith(`${container.url}/`);
}

async function uploadSpotQr(spotId, bytes) {
  if (!qrContainerPromise) {
    qrContainerPromise = (async () => {
      const connectionString = process.env.StorageConnection;
      if (!connectionString) throw new Error("StorageConnection app setting is missing.");
      const service = BlobServiceClient.fromConnectionString(connectionString);
      const container = service.getContainerClient(QR_CONTAINER_NAME);
      await container.createIfNotExists({ access: "blob" });
      return container;
    })().catch((error) => {
      qrContainerPromise = null;
      throw error;
    });
  }
  const container = await qrContainerPromise;
  const blob = container.getBlockBlobClient(`spot-${spotId}.png`);
  await blob.uploadData(bytes, { blobHTTPHeaders: { blobContentType: "image/png", blobCacheControl: "public, max-age=31536000, immutable" } });
  return blob.url;
}

async function deleteSpotQr(spotId) {
  if (!qrContainerPromise) {
    qrContainerPromise = (async () => {
      const connectionString = process.env.StorageConnection;
      if (!connectionString) throw new Error("StorageConnection app setting is missing.");
      const service = BlobServiceClient.fromConnectionString(connectionString);
      const container = service.getContainerClient(QR_CONTAINER_NAME);
      await container.createIfNotExists({ access: "blob" });
      return container;
    })().catch((error) => {
      qrContainerPromise = null;
      throw error;
    });
  }
  const container = await qrContainerPromise;
  await container.getBlockBlobClient(`spot-${spotId}.png`).deleteIfExists();
}

module.exports = { getImagesContainer, uploadImage, isOurImageUrl, uploadSpotQr, deleteSpotQr };
