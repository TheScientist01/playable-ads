import { execText, exec as defaultExec, type Exec } from './exec.ts';

/** Width and height from a PNG's header. */
export const pngSize = (png: Buffer) => {
  if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) throw new Error('Not a PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
};

/** A JPEG no wider than `width`, plus the factor that maps its pixels back to the original's. */
export const shrink = async (ffmpeg: string, png: Buffer, width: number, run: Exec = defaultExec) => {
  const size = pngSize(png);
  const target = Math.min(width, size.width);
  const result = await run(ffmpeg, ['-v', 'error', '-f', 'png_pipe', '-i', 'pipe:0', '-vf', `scale=${target}:-2`, '-q:v', '4', '-f', 'image2', '-c:v', 'mjpeg', 'pipe:1'], {
    input: png,
    timeoutMs: 30_000,
  });
  if (result.code !== 0) throw new Error(`ffmpeg could not shrink a screenshot: ${result.stderr.slice(-300)}`);
  return { jpeg: result.stdout, scale: size.width / target, width: target, height: Math.round(size.height / (size.width / target)) };
};

/** A 64-bit average hash (hex) of an image: equal or near hashes mean the same screen. */
export const averageHash = async (ffmpeg: string, png: Buffer, run: Exec = defaultExec) => {
  const result = await run(ffmpeg, ['-v', 'error', '-f', 'png_pipe', '-i', 'pipe:0', '-vf', 'scale=8:8:flags=area,format=gray', '-f', 'rawvideo', 'pipe:1'], {
    input: png,
    timeoutMs: 30_000,
  });
  if (result.code !== 0 || result.stdout.length < 64) throw new Error(`ffmpeg could not hash a screenshot: ${result.stderr.slice(-300)}`);
  return hashPixels(result.stdout.subarray(0, 64));
};

export const hashPixels = (gray: Uint8Array) => {
  const mean = gray.reduce((sum, value) => sum + value, 0) / gray.length;
  let bits = 0n;
  for (const value of gray) bits = (bits << 1n) | (value > mean ? 1n : 0n);
  return bits.toString(16).padStart(gray.length / 4, '0');
};

export const hammingDistance = (a: string, b: string) => {
  let diff = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let count = 0;
  while (diff) {
    count += Number(diff & 1n);
    diff >>= 1n;
  }
  return count;
};

/** Seconds of video in a file, from ffprobe next to ffmpeg. */
export const videoSeconds = async (ffmpeg: string, file: string, run: Exec = defaultExec) => {
  const ffprobe = ffmpeg.replace(/ffmpeg$/, 'ffprobe');
  const text = await execText(run, ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return Number.parseFloat(text) || 0;
};
