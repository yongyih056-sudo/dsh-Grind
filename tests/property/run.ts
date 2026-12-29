/** 属性测试默认轮数；`PROPERTY_RUNS` 可以覆盖（夜间 CI 用更大的值）。 */
export function runs(base: number): number {
  const override = Number(process.env.PROPERTY_RUNS)
  return Number.isInteger(override) && override > 0 ? override : base
}
