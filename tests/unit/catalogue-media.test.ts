import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  approvedMediaUrl, imageDerivatives, imageSignatures, mediaMime, parseMediaManifest,
} from "../../scripts/catalogue-media.ts";

const manifestPath = resolve("docs/SEMENCE_P02_PUBLIC_CATALOGUE/media_manifest.csv");

describe("SEM-P02B local media validation", () => {
  it("accepts only semence.bg upload URLs over HTTPS", () => {
    expect(approvedMediaUrl("https://semence.bg/wp-content/uploads/2026/03/sample.webp").hostname).toBe("semence.bg");
    expect(() => approvedMediaUrl("http://semence.bg/wp-content/uploads/2026/03/sample.webp")).toThrow(/Unapproved/);
    expect(() => approvedMediaUrl("https://cdn.example/wp-content/uploads/2026/03/sample.webp")).toThrow(/Unapproved/);
    expect(() => approvedMediaUrl("https://semence.bg/wp-content/plugins/sample.webp")).toThrow(/Unapproved/);
    expect(() => approvedMediaUrl("https://semence.bg/wp-content/uploads/../secret.webp")).toThrow(/Unapproved|normalized/);
  });

  it("accepts raster MIME types only and checks magic bytes", () => {
    expect(mediaMime("image/jpeg; charset=binary")).toBe("image/jpeg");
    expect(mediaMime("IMAGE/WEBP")).toBe("image/webp");
    expect(mediaMime("image/avif")).toBe("image/avif");
    expect(() => mediaMime("image/svg+xml")).toThrow(/Unexpected MIME/);
    expect(() => mediaMime("text/html")).toThrow(/Unexpected MIME/);
    expect(() => mediaMime("")).toThrow(/Unexpected MIME/);

    expect(imageSignatures["image/jpeg"](Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe(true);
    expect(imageSignatures["image/png"](Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    expect(imageSignatures["image/webp"](Buffer.from("RIFF0000WEBP"))).toBe(true);
    expect(imageSignatures["image/gif"](Buffer.from("GIF89a"))).toBe(true);
    expect(imageSignatures["image/avif"](Buffer.from("\u0000\u0000\u0000\u001cftypavif"))).toBe(true);
    expect(imageSignatures["image/png"](Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\">"))).toBe(false);
    expect(imageSignatures["image/jpeg"](Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(false);
  });

  it("covers all 340 manifest images with pending rights and approved source URLs", async () => {
    const rows = parseMediaManifest(await readFile(manifestPath, "utf8"));
    expect(rows).toHaveLength(340);
    expect(new Set(rows.map((row) => row.source_image_id)).size).toBe(340);
    expect(rows.every((row) => row.rights_status === "requires_merchant_confirmation")).toBe(true);
    for (const row of rows) {
      expect(approvedMediaUrl(row.source_image_url).hostname).toBe("semence.bg");
      expect(Number.isSafeInteger(Number(row.source_image_id))).toBe(true);
    }
  });

  it("generates bounded WebP and AVIF derivatives and rejects unreadable data", async () => {
    const source = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#446633" } }).png().toBuffer();
    const result = await imageDerivatives(source);
    expect(result).toMatchObject({ width: 64, height: 48 });
    expect(result.output.map((item) => [item.format, item.width, item.height])).toEqual([
      ["webp", 64, 48], ["avif", 64, 48],
    ]);
    expect(result.output.every((item) => item.data.length > 0)).toBe(true);
    await expect(imageDerivatives(Buffer.from("not an image"))).rejects.toThrow();
  });
});
