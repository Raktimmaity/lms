import { parentPort, workerData } from 'node:worker_threads'
import WordExtractor from 'word-extractor'

const document = await new WordExtractor().extract(Buffer.from(workerData))
parentPort.postMessage(document.getBody())
