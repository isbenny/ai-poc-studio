import { plan_clip } from './scenarios.mjs';
import { download } from './kit.mjs';
export function videoPanel(root, p, { notify, record }) {
  root.innerHTML = `<div class="clip-view"><div class="screen"><div class="pane"><span>原片</span><video id="movie" playsinline muted preload="auto"></video></div><div class="pane"><span>裁切预览</span><canvas id="monitor" width="960" height="540" aria-label="成片画幅预览"></canvas></div><span id="timecode">00.00</span></div>
 <div class="transport"><button id="playClip" aria-label="播放或暂停">▶</button><input id="scrub" type="range" min="0" max="12" step=".01" value="0" aria-label="时间轴"><small id="clipLen"></small></div>
 <div class="clip-config"><label>入点 / 秒<input type="number" id="inPoint" min="0" value="0" step="0.1"></label><label>出点 / 秒<input type="number" id="outPoint" min="0" step=".1" value="${p.seconds}"></label><label>成片画幅<select id="aspect"><option>16:9</option><option>9:16</option><option>1:1</option></select></label><label class="mute"><input type="checkbox" id="silent">静音</label></div>
 <div class="command"><label class="button">换素材<input id="footage" type="file" accept="video/*" hidden></label><button id="edl">剪辑单</button><button id="render" class="primary">导出视频</button></div>
 <small id="movieStatus" role="status">示例素材 · 12 秒，导出时请保持页面在前台</small><div id="output"></div></div>`;
  const el = (k) => root.querySelector('#' + k),
    v = el('movie'),
    cv = el('monitor'),
    ctx = cv.getContext('2d');
  let src,
    output,
    rec,
    raf,
    done = false,
    disposed = false,
    busy = false,
    ac,
    dest,
    sourceNode,
    gen = 0;
  el('aspect').value = p.ratio;
  el('silent').checked = p.mute;
  const values = () =>
    plan_clip({
      start: el('inPoint').valueAsNumber,
      end: el('outPoint').valueAsNumber,
      duration: v.duration,
      ratio: el('aspect').value,
      mute: el('silent').checked,
    });
  const msg = (s) => (el('movieStatus').textContent = s);
  const invalidate = () => {
    gen++;
    el('output').replaceChildren();
    if (output) URL.revokeObjectURL(output);
    record('');
  };
  function draw() {
    if (v.readyState < 2) return;
    const w = cv.width,
      h = cv.height,
      k = Math.max(w / v.videoWidth, h / v.videoHeight);
    ctx.drawImage(
      v,
      (w - v.videoWidth * k) / 2,
      (h - v.videoHeight * k) / 2,
      v.videoWidth * k,
      v.videoHeight * k,
    );
    el('timecode').textContent = v.currentTime.toFixed(2) + ' / ' + v.duration.toFixed(2);
    el('scrub').value = v.currentTime;
  }
  function change() {
    v.pause();
    invalidate();
    try {
      const s = values();
      cv.width = s.width;
      cv.height = s.height;
      v.currentTime = s.start;
      draw();
      el('clipLen').textContent = s.seconds + ' 秒';
      msg(
        (src ? '本地素材' : '示例素材') +
          ' · ' +
          s.width +
          ' × ' +
          s.height +
          ' · ' +
          (s.mute ? '静音' : '保留原声') +
          ' · 导出时保持页面在前台',
      );
    } catch (e) {
      msg(e.message);
    }
  }
  function locked(x) {
    busy = x;
    root.querySelectorAll('input,select,button').forEach((a) => (a.disabled = x));
    el('render').textContent = x ? '正在导出…' : '导出视频';
  }
  function end(success) {
    done = success;
    cancelAnimationFrame(raf);
    v.pause();
    if (rec?.state === 'recording') rec.stop();
  }
  function tick() {
    draw();
    if (v.currentTime >= Number(el('outPoint').value) - 0.008 || v.ended) {
      end(true);
      return;
    }
    if (!v.paused) raf = requestAnimationFrame(tick);
  }
  v.onended = () => end(true);
  v.onplay = () => {
    el('playClip').textContent = 'Ⅱ';
    cancelAnimationFrame(raf);
    tick();
  };
  v.onpause = () => {
    el('playClip').textContent = '▶';
  };
  v.onseeked = draw;
  v.onloadeddata = () => {
    el('scrub').max = v.duration;
    el('inPoint').value = !src && p.clip && p.clip.end <= v.duration ? p.clip.start : 0;
    el('outPoint').value =
      !src && p.clip ? Math.min(v.duration, p.clip.end) : Math.min(v.duration, p.seconds);
    change();
    if (v.duration < p.seconds) msg('原片短于需求，已将出点限制在片尾。可更换素材。');
  };
  v.onerror = () => {
    if (!disposed) {
      end(false);
      msg('素材解码失败，请选择浏览器支持的 MP4 或 WebM');
    }
  };
  el('footage').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    invalidate();
    v.pause();
    if (src) URL.revokeObjectURL(src);
    v.src = src = URL.createObjectURL(file);
    el('inPoint').value = 0;
  };
  el('scrub').oninput = (e) => {
    v.pause();
    v.currentTime = Number(e.target.value);
  };
  for (const k of ['aspect', 'silent', 'inPoint', 'outPoint']) el(k).oninput = change;
  el('playClip').onclick = async () => {
    if (!v.paused) return v.pause();
    try {
      const s = values();
      if (v.currentTime < s.start || v.currentTime >= s.end - 0.03) v.currentTime = s.start;
      v.muted = s.mute;
      await ac?.resume();
      await v.play();
    } catch (e) {
      msg(e.message);
    }
  };
  el('edl').onclick = () => {
    try {
      const s = values();
      download('clip.json', new Blob([JSON.stringify(s, null, 2)]));
      if (!output) record('已生成剪辑单 · ' + s.seconds + ' 秒 · ' + s.ratio + '，尚需核对成片');
    } catch (e) {
      notify(e.message);
    }
  };
  el('render').onclick = async () => {
    let tracks = [];
    try {
      const s = values();
      if (!cv.captureStream || !window.MediaRecorder)
        throw Error('当前浏览器不支持录制，请用交付包内 FFmpeg 导出');
      locked(true);
      invalidate();
      v.pause();
      done = false;
      const n = gen;
      const stream = cv.captureStream(30);
      tracks = stream.getVideoTracks();
      if (!s.mute) {
        if (!ac) {
          ac = new AudioContext();
          sourceNode = ac.createMediaElementSource(v);
          dest = ac.createMediaStreamDestination();
          sourceNode.connect(dest);
          sourceNode.connect(ac.destination);
        }
        await ac.resume();
        stream.addTrack(dest.stream.getAudioTracks()[0]);
      }
      v.muted = s.mute;
      const mime = [
        'video/mp4;codecs=avc1.42001f,mp4a.40.2',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ].find((t) => MediaRecorder.isTypeSupported(t));
      if (!mime) throw Error('此浏览器没有可用编码器');
      const chunks = [];
      rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3500000 });
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onerror = () => end(false);
      rec.onstop = () => {
        tracks.forEach((t) => t.stop());
        if (disposed || gen !== n) return;
        locked(false);
        if (!done || !chunks.length) {
          msg('已中止导出，请保持前台重新试剪');
          return;
        }
        const file = new Blob(chunks, { type: mime }),
          ext = mime.includes('mp4') ? 'mp4' : 'webm';
        output = URL.createObjectURL(file);
        el('output').innerHTML =
          `<video controls playsinline src="${output}"></video><a class="button" href="${output}" download="cut.${ext}">下载成片 · ${ext.toUpperCase()}</a>`;
        msg('已生成 ' + Math.round(file.size / 1024) + ' KB · 浏览器实时录制，请复查时长、声音和构图');
        record(
          '已生成 ' +
            ext.toUpperCase() +
            ' · ' +
            (src ? '本地' : '示例') +
            '素材 · 目标 ' +
            s.seconds +
            ' 秒 · ' +
            s.ratio +
            '，待人工看片',
        );
      };
      if (Math.abs(v.currentTime - s.start) > 0.001 || v.seeking)
        await new Promise((ok, fail) => {
          const tid = setTimeout(() => fail(Error('视频定位超时')), 5000);
          v.addEventListener(
            'seeked',
            () => {
              clearTimeout(tid);
              ok();
            },
            { once: true },
          );
          v.currentTime = s.start;
        });
      if (disposed) return;
      draw();
      rec.start();
      await v.play();
    } catch (e) {
      end(false);
      tracks.forEach((t) => t.stop());
      if (!disposed) {
        locked(false);
        msg(e.message);
      }
    }
  };
  const hide = () => {
    if (document.hidden && busy) end(false);
  };
  document.addEventListener('visibilitychange', hide);
  v.src = './dawn.mp4';
  return {
    spec: () => {
      try {
        const s = values();
        return { ...p, ratio: s.ratio, seconds: s.seconds, mute: s.mute, clip: s };
      } catch {
        return null;
      }
    },
    pause() {
      if (busy) end(false);
      else v.pause();
    },
    destroy() {
      disposed = true;
      end(false);
      document.removeEventListener('visibilitychange', hide);
      v.removeAttribute('src');
      v.load();
      ac?.close();
      [src, output].filter(Boolean).forEach((u) => URL.revokeObjectURL(u));
    },
  };
}
