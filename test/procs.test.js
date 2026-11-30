// @ts-check
// macOS / Linux 的进程与端口工具：用真实进程验证，Windows 上跳过（那边走 PowerShell，另有回归测试）。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, realpath, rm, symlink } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { isOwnProcess, killProjectProcesses, listProjectProcesses, portOwner } from '../src/runtime/procs.js'

const skip = process.platform === 'win32' ? 'Windows 走 PowerShell 分支' : false

/** 把 sleep 软链到临时 projectDir/.venv/bin/python（和真实 venv 一样是链接；macOS 上拷贝带签名的系统二进制会被直接杀掉），模拟"我们拉起的、在 projectDir 之下的进程"。 */
async function startFakeChild() {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'goofish-procs-')))
  const bin = join(dir, '.venv', 'bin')
  await mkdir(bin, { recursive: true })
  const exe = join(bin, 'python')
  await symlink('/bin/sleep', exe)
  const child = spawn(exe, ['60'], { stdio: 'ignore' })
  await new Promise((resolve) => setTimeout(resolve, 300))
  return { dir, child }
}

test('listProjectProcesses 只认 projectDir 之下的可执行文件', { skip }, async () => {
  const { dir, child } = await startFakeChild()
  try {
    const rows = await listProjectProcesses(dir)
    assert.deepEqual(rows.map((row) => row.pid), [child.pid])
    // 别的目录看不到它
    assert.deepEqual(await listProjectProcesses(join(dir, 'other')), [])
  } finally {
    child.kill('SIGKILL')
    await rm(dir, { recursive: true, force: true })
  }
})

test('killProjectProcesses 结束 projectDir 下的进程，不碰自己', { skip }, async () => {
  const { dir, child } = await startFakeChild()
  try {
    const exited = new Promise((resolve) => child.once('exit', resolve))
    const killed = await killProjectProcesses(dir)
    assert.deepEqual(killed.map((row) => row.pid), [child.pid])
    await exited
    assert.deepEqual(await listProjectProcesses(dir), [])
  } finally {
    child.kill('SIGKILL')
    await rm(dir, { recursive: true, force: true })
  }
})

test('portOwner 取到监听者；不在 projectDir 下就不是自己的进程', { skip }, async () => {
  const server = createServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)))
  try {
    const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port
    const owner = await portOwner(port)
    assert.ok(owner, 'lsof 应该能找到监听者')
    assert.equal(owner.pid, process.pid)
    assert.equal(isOwnProcess(owner, '/nonexistent/goofish'), false)
  } finally {
    server.close()
  }
  assert.equal(await portOwner(1), null)
})
