import { run, type Said } from './scene'
const f = run(h => postMessage(h)); onmessage = (e: MessageEvent<Said>) => { void f(e.data) }
