/** Private adapter types: bounded object paths keep recursive row models finite. */
type AtomicField = readonly unknown[] | Date | RegExp | ReadonlyMap<unknown, unknown>
  | ReadonlySet<unknown> | Promise<unknown> | ((...args: never[]) => unknown);

export type VueFieldPath<T, Depth extends readonly unknown[] = [1, 1, 1, 1, 1]> =
  Depth extends readonly [unknown, ...infer Rest]
    ? T extends object
      ? T extends AtomicField ? never : {
        [Key in keyof T & string]-?: Key | `${Key}.${VueFieldPath<T[Key], Rest>}`;
      }[keyof T & string]
      : never
    : never;

/** 중간 객체가 없거나 union의 다른 분기이면 Core 조회와 같이 undefined가 된다. */
export type VueFieldValue<T, Path extends string> = T extends unknown
  ? T extends null | undefined ? undefined
    : Path extends `${infer Key}.${infer Rest}`
      ? Key extends keyof T ? VueFieldValue<T[Key], Rest> : undefined
      : Path extends keyof T ? T[Path] : undefined
  : never;
