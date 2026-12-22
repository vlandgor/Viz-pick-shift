// The camera: reads QR codes from the video a few times a second. The picture never leaves the phone.
import { $ } from "../core/util";

let stream: MediaStream | null = null, timer = 0, run = 0;

export const scanMsg = (msg: string) => { $("scanMsg").textContent = msg; };

/** open the scanner. onCode gets every code it reads and returns true when it is done */
export async function startScan(onCode: (text: string) => boolean) {
  stopScan();
  const me = ++run, video = $("cam") as HTMLVideoElement;
  ($("codeIn") as HTMLInputElement).value = "";
  $("scan").classList.add("on"); $("scan").classList.remove("nocam");
  scanMsg("Point the camera at the code on their phone.");
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
    const [s, { default: jsQR }] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }), import("jsqr")]);
    if (me !== run) { s.getTracks().forEach(t => t.stop()); return; }   // closed while asking
    stream = s; video.srcObject = s; await video.play();
    const cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true })!;
    let last = "";
    timer = window.setInterval(() => {
      const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
      const k = Math.min(1, 640 / Math.max(w, h)); cv.width = w * k; cv.height = h * k;
      g.drawImage(video, 0, 0, cv.width, cv.height);
      const hit = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: "dontInvert" });
      if (!hit?.data || hit.data === last) return;    // the same wrong code is reported once
      last = hit.data; onCode(hit.data);
    }, 160);
  } catch (e) {
    if (me !== run) return;
    stopScan(); $("scan").classList.add("nocam");
    scanMsg("The camera isn't available. Allow it in your phone's settings, or type the 12 letters under their code.");
  }
}
export function stopScan() {
  run++; clearInterval(timer);
  stream?.getTracks().forEach(t => t.stop()); stream = null;
  ($("cam") as HTMLVideoElement).srcObject = null;
}
