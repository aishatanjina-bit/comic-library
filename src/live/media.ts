/* Camera and microphone. Nothing here leaves the device: `VideoPublisher` is the seam where a
   production build sends the stream to an SFU. */
export interface VideoPublisher { publish(stream: MediaStream, session: string): Promise<void>; stop(): Promise<void> }
export type MediaProblem = 'refused' | 'missing' | 'unavailable'
export async function openMedia(video: boolean, audio: boolean): Promise<{ stream?: MediaStream; problem?: MediaProblem }> {
  if (!navigator.mediaDevices?.getUserMedia) return { problem: 'unavailable' }
  try { return { stream: await navigator.mediaDevices.getUserMedia({ video: video ? { width: 640, height: 480, facingMode: 'user' } : false, audio }) } }
  catch (e) { const n = (e as DOMException).name; return { problem: n === 'NotFoundError' || n === 'OverconstrainedError' ? 'missing' : n === 'NotAllowedError' ? 'refused' : 'unavailable' } }
}
export const closeMedia = (s: MediaStream | null) => s?.getTracks().forEach(t => t.stop())
