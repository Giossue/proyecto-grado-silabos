const COEFFICIENTS = [2, 1, 2, 1, 2, 1, 2, 1, 2]

export function isValidCedula(value: string): boolean {
  if (!/^\d{10}$/.test(value)) return false
  const province = Number(value.slice(0, 2))
  if ((province < 1 || province > 24) && province !== 30) return false
  if (Number(value[2]) > 5) return false
  const total = COEFFICIENTS.reduce((sum, coefficient, index) => {
    const product = coefficient * Number(value[index])
    return sum + (product > 9 ? product - 9 : product)
  }, 0)
  return (10 - (total % 10)) % 10 === Number(value[9])
}
