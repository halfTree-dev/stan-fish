// 创建一个文件元素 a href，指向指定内容的文件，然后模拟鼠标点击
// 令用户下载该文件
export function downloadText(filename: string, text: string, mime: string = 'text/plain'): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
