export interface PriceUpdate {
  verification: "full" | "partial";
  feedId: string;
  price: bigint;
  conf: bigint;
  expo: number;
  publishTime: number;
  prevPublishTime: number;
  postedSlot: bigint;
}

/**
 * Decode a Pyth Receiver PriceUpdateV2 account:
 * disc(8) | write_authority(32) | verification_level(enum: Partial{u8}=0 | Full=1)
 * | feed_id(32) | price i64 | conf u64 | exponent i32 | publish_time i64
 * | prev_publish_time i64 | ema_price i64 | ema_conf u64 | posted_slot u64
 */
export function decodePriceUpdateV2(data: Buffer | Uint8Array): PriceUpdate {
  const b = Buffer.from(data);
  if (b.length < 41) throw new Error("PriceUpdateV2: data too short");
  const tag = b[40];
  if (tag !== 0 && tag !== 1) throw new Error(`PriceUpdateV2: bad verification tag ${tag}`);
  let o = tag === 0 ? 42 : 41;
  if (b.length < o + 32 + 8 * 7 + 4) throw new Error("PriceUpdateV2: data too short");
  const feedId = b.subarray(o, o + 32).toString("hex");
  o += 32;
  const price = b.readBigInt64LE(o);
  const conf = b.readBigUInt64LE(o + 8);
  const expo = b.readInt32LE(o + 16);
  const publishTime = Number(b.readBigInt64LE(o + 20));
  const prevPublishTime = Number(b.readBigInt64LE(o + 28));
  const postedSlot = b.readBigUInt64LE(o + 52);
  return { verification: tag === 1 ? "full" : "partial", feedId, price, conf, expo, publishTime, prevPublishTime, postedSlot };
}

export function priceToNumber(price: bigint, expo: number): number {
  return Number(price) * 10 ** expo;
}
