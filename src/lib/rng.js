/** 字串 → 32-bit 種子。同樣的輸入永遠得到同樣的值。 */
export function hashSeed(str) {
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return (h ^= h >>> 16) >>> 0
  }
}

/** 快速且分布均勻的 PRNG，回傳 [0, 1)。 */
export function mulberry32(a) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 由任意字串建立一個確定性的隨機器。 */
export function makeRng(seedStr) {
  const rand = mulberry32(hashSeed(String(seedStr))())
  return {
    next: rand,
    /** [min, max) 之間的浮點數 */
    range: (min, max) => min + rand() * (max - min),
    /** 從陣列中挑一個 */
    pick: (arr) => arr[Math.floor(rand() * arr.length) % arr.length],
    /** 依權重挑一個 index */
    weighted: (weights) => {
      const total = weights.reduce((a, b) => a + b, 0)
      let r = rand() * total
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i]
        if (r <= 0) return i
      }
      return weights.length - 1
    },
  }
}
