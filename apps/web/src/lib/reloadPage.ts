export const reloadPage = (): void => {
  document.querySelectorAll("iframe").forEach((frame) => frame.remove())
  window.location.reload()
}
