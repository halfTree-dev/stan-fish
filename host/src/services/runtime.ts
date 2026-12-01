import { Logger } from './logger'
import { Identity } from './identity'

export const logger = new Logger()
export const identity = new Identity(localStorage)

export function startServices(): void {}

export function stopServices(): void {}
