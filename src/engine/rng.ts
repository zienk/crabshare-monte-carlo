// xoshiro128++ 1.0, https://prng.di.unimi.it/xoshiro128plusplus.c
import { normalQuantile } from './dist';

const JUMP = [0x8764000b, 0xf542d2d3, 0x6fa035c3, 0x77f2db5b];

export class Rng {
  private constructor(
    private s0: number,
    private s1: number,
    private s2: number,
    private s3: number,
  ) {}

  static fromState(a: number, b: number, c: number, d: number): Rng {
    return new Rng(a | 0, b | 0, c | 0, d | 0);
  }

  // Block k of a seed starts k * 2^64 steps into the seed's stream, so blocks never overlap.
  static forBlock(seed: number, block: number): Rng {
    let x = seed | 0;
    const splitmix32 = () => {
      x = (x + 0x9e3779b9) | 0;
      let t = x ^ (x >>> 16);
      t = Math.imul(t, 0x21f0aaad);
      t ^= t >>> 15;
      t = Math.imul(t, 0x735a2d97);
      return t ^ (t >>> 15);
    };
    const rng = new Rng(splitmix32(), splitmix32(), splitmix32(), splitmix32());
    for (let i = 0; i < block; i++) rng.jump();
    return rng;
  }

  nextU32(): number {
    const sum = (this.s0 + this.s3) | 0;
    const result = (((sum << 7) | (sum >>> 25)) + this.s0) >>> 0;
    const t = this.s1 << 9;
    this.s2 ^= this.s0;
    this.s3 ^= this.s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = (this.s3 << 11) | (this.s3 >>> 21);
    return result;
  }

  // Equivalent to 2^64 calls of nextU32().
  jump(): void {
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    for (const word of JUMP) {
      for (let bit = 0; bit < 32; bit++) {
        if (word & (1 << bit)) {
          s0 ^= this.s0;
          s1 ^= this.s1;
          s2 ^= this.s2;
          s3 ^= this.s3;
        }
        this.nextU32();
      }
    }
    this.s0 = s0;
    this.s1 = s1;
    this.s2 = s2;
    this.s3 = s3;
  }

  uniform(): number {
    return (this.nextU32() + 0.5) / 4294967296;
  }

  normal(): number {
    return normalQuantile(this.uniform());
  }
}
