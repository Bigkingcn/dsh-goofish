// @ts-check
// 跨平台路径工具：按路径本身的形状选 win32 / posix 规则，而不是按当前系统。
//
// 好处：Windows 盘符路径在任何系统上都按 Windows 语义比较（大小写不敏感、反斜杠），
// 单测因此不依赖运行平台；真正的"这个路径在本机能不能用"由 validateConfig 另外判断。

import { posix, win32 } from 'node:path'

/** 是不是盘符开头的 Windows 路径（C:\ 或 C:/）。 */
export function isWindowsPath(value) {
  return /^[A-Za-z]:[\\/]/.test(String(value ?? ''))
}

/** 按路径形状选 path 实现。 */
export function pathFor(value) {
  return isWindowsPath(value) ? win32 : posix
}

/**
 * candidate 是否在 dir 之下（含 dir 本身）。
 * 规范化后比较：盘符大小写、尾部分隔符、`..` 都不该影响判断；Windows 路径大小写不敏感。
 * @param {string} dir
 * @param {string} candidate
 */
export function isUnder(dir, candidate) {
  if (!candidate) return false
  const api = pathFor(dir)
  const root = api.resolve(dir)
  // 相对路径按 dir 解析，绝对路径原样规范化
  const target = api.resolve(dir, candidate)
  const win = api === win32
  const left = win ? root.toLowerCase() : root
  const right = win ? target.toLowerCase() : target
  return right === left || right.startsWith(left.endsWith(api.sep) ? left : left + api.sep)
}

/** 平台相关的路径约定（venv 里的解释器、默认命令名）。 */
export function venvPythonPath(projectDir, platform = process.platform) {
  return platform === 'win32'
    ? win32.join(projectDir, '.venv', 'Scripts', 'python.exe')
    : posix.join(projectDir, '.venv', 'bin', 'python')
}

export function defaultPythonCommand(platform = process.platform) {
  return platform === 'win32' ? 'python' : 'python3'
}
