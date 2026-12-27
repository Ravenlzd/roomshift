import sharp from "sharp";
const maxMb=Number(process.env.MAX_UPLOAD_MB || 4);
const maxPixels=Number(process.env.MAX_IMAGE_PIXELS || 40_000_000);
export async function validateImage(file: File) {
 if(!file || file.size===0) throw new Error("Choose an image first.");
 if(file.size>maxMb*1024*1024) throw new Error(`Image must be smaller than ${maxMb} MB.`);
 const buffer=Buffer.from(await file.arrayBuffer());
 let meta;
 try { meta=await sharp(buffer,{limitInputPixels:maxPixels}).metadata(); } catch { throw new Error("The uploaded file is not a valid image."); }
 if(!["jpeg","png","webp"].includes(meta.format || "")) throw new Error("Only JPEG, PNG and WebP images are supported.");
 if(!meta.width || !meta.height || meta.width*meta.height>maxPixels) throw new Error("Image dimensions exceed the permitted limit.");
 return { buffer: await sharp(buffer,{limitInputPixels:maxPixels}).rotate().png().toBuffer(), width:meta.width, height:meta.height, mimeType:"image/png" as const };
}
