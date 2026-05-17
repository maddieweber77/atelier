/**
 * File storage helpers for Cloudflare R2 (S3-compatible).
 *
 * Upload flow:
 * 1. Client requests a presigned upload URL
 * 2. Client uploads directly to R2
 * 3. We store the file metadata on the order
 */

interface PresignedUpload {
  uploadUrl: string;
  fileUrl: string;
  key: string;
}

/**
 * Generate a presigned upload URL for R2/S3.
 * Returns the URL the client should PUT the file to, and the public URL.
 */
export async function getPresignedUploadUrl(
  orderNumber: string,
  filename: string
): Promise<PresignedUpload> {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  const publicUrl = process.env.R2_PUBLIC_URL;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("R2 credentials not configured");
  }

  const key = `orders/${orderNumber}/${Date.now()}-${filename}`;

  // For now, return a placeholder — actual S3 presigning requires @aws-sdk/s3-request-presigner
  // which we'll install when R2 credentials are provided
  return {
    uploadUrl: `https://${bucket}.${accountId}.r2.cloudflarestorage.com/${key}`,
    fileUrl: publicUrl ? `${publicUrl}/${key}` : `https://${bucket}.${accountId}.r2.cloudflarestorage.com/${key}`,
    key,
  };
}
