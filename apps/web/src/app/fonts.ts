import localFont from "next/font/local"

export const brandFont = localFont({
  src: "../../../../packages/ui-core/dist/assets/fonts/ueb-script/UEBScript.woff2",
  variable: "--font-ueb-script",
  weight: "400",
  display: "block",
  adjustFontFallback: false,
  declarations: [
    { prop: "size-adjust", value: "85%" },
    { prop: "ascent-override", value: "85%" },
    { prop: "descent-override", value: "35%" },
    { prop: "line-gap-override", value: "0%" },
  ],
})

export const textFont = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: false,
})
