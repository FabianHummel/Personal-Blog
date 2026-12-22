import { homeBackgroundPlaylist } from '../data/home-background-playlist';

interface SceneImages {
  background: ImageBitmap;
  subject: ImageBitmap;
}

let cleanupBackground: (() => void) | undefined;
let activeBackground: HTMLElement | null = null;

function initializeHomeBackground() {
  const canvas = document.querySelector<HTMLCanvasElement>('.background-canvas');
  const background = canvas?.closest<HTMLElement>('.hero-background');
  if (background && background === activeBackground) return;

  cleanupBackground?.();
  cleanupBackground = undefined;
  activeBackground = null;
  if (!canvas || !background) return;
  activeBackground = background;

  const depthFactor = 5;
  let targetOffsetX = 0;
  let targetOffsetY = 0;
  let inputTime = -Infinity;

  const smoothPosition = (value: number) => {
    const normalized = value * 2 - 1;
    if (normalized <= -1) return -1;
    if (normalized >= 1) return 1;
    return Math.sin((Math.PI / 2) * normalized);
  };

  const setOffset = (x: number, y: number) => {
    targetOffsetX = x;
    targetOffsetY = y;
    inputTime = performance.now();
    background.style.setProperty('--offset-x', `${x}px`);
    background.style.setProperty('--offset-y', `${y}px`);
  };

  const handleMouseMove = (event: MouseEvent) => {
    setOffset(
      depthFactor * smoothPosition(event.clientX / window.innerWidth),
      depthFactor * smoothPosition(event.clientY / window.innerHeight),
    );
  };

  const handleDeviceOrientation = (event: DeviceOrientationEvent) => {
    if (event.gamma === null || event.beta === null) return;
    setOffset(event.gamma / 10, event.beta / 6);
  };

  window.addEventListener('mousemove', handleMouseMove, { passive: true });
  window.addEventListener('deviceorientation', handleDeviceOrientation);
  cleanupBackground = () => {
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('deviceorientation', handleDeviceOrientation);
    if (activeBackground === background) activeBackground = null;
    cleanupBackground = undefined;
  };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = reducedMotion
    ? null
    : canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    });

  if (gl) {
      const playlist = homeBackgroundPlaylist;
      const shaders: WebGLShader[] = [];
      const textures: WebGLTexture[] = [];
      const sceneCache = new Map<number, SceneImages>();
      const sceneRequests = new Map<number, Promise<SceneImages>>();
      let program: WebGLProgram | null = null;
      let vertexBuffer: WebGLBuffer | null = null;
      let vertexArray: WebGLVertexArrayObject | null = null;
      let animationFrame = 0;
      let disposed = false;
      let visible = !document.hidden;
      let inViewport = true;
      let previousFrameTime: number | null = null;
      let elapsedSeconds = 0;
      let activeCycleIndex = 0;
      let imageWidth = 1;
      let imageHeight = 1;
      let currentOffsetX = 0;
      let currentOffsetY = 0;

      const dispose = () => {
        if (disposed) return;
        disposed = true;
        cancelAnimationFrame(animationFrame);
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('pagehide', dispose);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('deviceorientation', handleDeviceOrientation);
        sceneCache.forEach(({ background: sceneBackground, subject }) => {
          sceneBackground.close();
          subject.close();
        });
        sceneCache.clear();
        activeBackground = null;
        cleanupBackground = undefined;
        textures.forEach((texture) => gl.deleteTexture(texture));
        if (vertexBuffer) gl.deleteBuffer(vertexBuffer);
        if (vertexArray) gl.deleteVertexArray(vertexArray);
        if (program) gl.deleteProgram(program);
        shaders.forEach((shader) => gl.deleteShader(shader));
      };
      cleanupBackground = dispose;

      const fail = (error: unknown) => {
        if (disposed) return;
        console.error('Unable to render the home background with WebGL; using the CSS animation instead.', error);
        background.classList.remove('has-webgl');
        dispose();
      };

      const compileShader = (type: number, source: string) => {
        const shader = gl.createShader(type);
        if (!shader) throw new Error('Unable to create a WebGL shader.');
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          const details = gl.getShaderInfoLog(shader);
          gl.deleteShader(shader);
          throw new Error(`Shader compilation failed: ${details}`);
        }
        shaders.push(shader);
        return shader;
      };

      const readShader = async (path: string) => {
        const response = await fetch(path);
        if (!response.ok) throw new Error(`Failed to load shader: ${path}`);
        return response.text();
      };

      const fetchImage = async (path: string) => {
        const response = await fetch(path);
        if (!response.ok) throw new Error(`Failed to load background image: ${path}`);
        const imageBlob = await response.blob();
        return createImageBitmap(imageBlob, {
          premultiplyAlpha: 'premultiply',
          colorSpaceConversion: 'default',
        });
      };

      const loadScene = async (id: number): Promise<SceneImages> => {
        const cached = sceneCache.get(id);
        if (cached) return cached;

        let request = sceneRequests.get(id);
        if (!request) {
          request = Promise.all([
            fetchImage(`/img/home/backgrounds/${id}-background.webp`),
            fetchImage(`/img/home/backgrounds/${id}-subject.webp`),
          ])
            .then(([sceneBackground, subject]) => {
              const scene = { background: sceneBackground, subject };
              sceneCache.set(id, scene);
              sceneRequests.delete(id);
              return scene;
            })
            .catch((error: unknown) => {
              sceneRequests.delete(id);
              throw error;
            });
          sceneRequests.set(id, request);
        }
        return request;
      };

      const uploadLayer = (unit: number, image: TexImageSource) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      };

      const resizeCanvas = (width: number, height: number) => {
        const maxViewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
        const nextWidth = Math.min(width, maxViewport[0]);
        const nextHeight = Math.min(height, maxViewport[1]);
        if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
          canvas.width = nextWidth;
          canvas.height = nextHeight;
        }
      };

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;

        if (entry.devicePixelContentBoxSize) {
          const pixelBox = Array.isArray(entry.devicePixelContentBoxSize)
            ? entry.devicePixelContentBoxSize[0]
            : entry.devicePixelContentBoxSize;
          resizeCanvas(pixelBox.inlineSize, pixelBox.blockSize);
        } else {
          const dpr = window.devicePixelRatio || 1;
          resizeCanvas(
            Math.round(entry.contentRect.width * dpr),
            Math.round(entry.contentRect.height * dpr),
          );
        }
      });

      const intersectionObserver = new IntersectionObserver((entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
        syncRenderLoop();
      });

      const handleVisibilityChange = () => {
        visible = !document.hidden;
        syncRenderLoop();
      };

      const uniforms = {
        texture0: null as WebGLUniformLocation | null,
        texture1: null as WebGLUniformLocation | null,
        texture2: null as WebGLUniformLocation | null,
        texture3: null as WebGLUniformLocation | null,
        uvScale: null as WebGLUniformLocation | null,
        backgroundOffset: null as WebGLUniformLocation | null,
        subjectOffset: null as WebGLUniformLocation | null,
        transitionTime: null as WebGLUniformLocation | null,
        resolution: null as WebGLUniformLocation | null,
        tileSize: null as WebGLUniformLocation | null,
      };

      const syncRenderLoop = () => {
        if (disposed) return;
        if (visible && inViewport && animationFrame === 0) {
          previousFrameTime = null;
          animationFrame = requestAnimationFrame(renderFrame);
        } else if ((!visible || !inViewport) && animationFrame !== 0) {
          cancelAnimationFrame(animationFrame);
          animationFrame = 0;
        }
      };

      const uploadCycle = (cycleIndex: number) => {
        const currentId = playlist[cycleIndex % playlist.length]!;
        const nextId = playlist[(cycleIndex + 1) % playlist.length]!;

        void loadScene(currentId)
          .then((scene) => {
            if (disposed || cycleIndex !== activeCycleIndex) return;
            imageWidth = scene.background.width;
            imageHeight = scene.background.height;
            uploadLayer(0, scene.background);
            uploadLayer(1, scene.subject);
          })
          .catch(fail);

        void loadScene(nextId)
          .then((scene) => {
            if (disposed || cycleIndex !== activeCycleIndex) return;
            uploadLayer(2, scene.background);
            uploadLayer(3, scene.subject);
          })
          .catch(fail);
      };

      function renderFrame(now: number) {
        animationFrame = 0;
        if (disposed || !visible || !inViewport) return;

        if (previousFrameTime !== null) {
          elapsedSeconds += Math.min((now - previousFrameTime) / 1000, 0.1);
        }
        previousFrameTime = now;

        const cycleIndex = Math.floor(elapsedSeconds / 10);
        if (cycleIndex !== activeCycleIndex) {
          activeCycleIndex = cycleIndex;
          uploadCycle(cycleIndex);
        }

        const idleSeconds = Math.max(0, (now - inputTime) / 1000);
        const inputStrength = Math.max(0, 1 - idleSeconds / 3);
        const automaticOffsetX = Math.sin(now / 5300) * 1.5;
        const automaticOffsetY = Math.cos(now / 6700) * 1.5;
        const targetX = targetOffsetX * inputStrength + automaticOffsetX;
        const targetY = targetOffsetY * inputStrength + automaticOffsetY;
        currentOffsetX += (targetX - currentOffsetX) * 0.08;
        currentOffsetY += (targetY - currentOffsetY) * 0.08;

        const width = gl.drawingBufferWidth;
        const height = gl.drawingBufferHeight;
        if (width > 0 && height > 0 && imageWidth > 0) {
          const dpr = window.devicePixelRatio || 1;
          const style = window.getComputedStyle(canvas);
          const readCssNumber = (name: string, fallback: number) => {
            const value = Number.parseFloat(style.getPropertyValue(name));
            return Number.isFinite(value) ? value : fallback;
          };

          const sizePercent = readCssNumber('--bg-size', 100);
          const backgroundX = readCssNumber('--bg-x', 50);
          const backgroundY = readCssNumber('--bg-y', 50);
          const parallaxOffset = readCssNumber('--parallax-offset', 0);
          const tileSize = readCssNumber('--tile-size', 100);
          const renderedWidth = width * (sizePercent / 100);
          const renderedHeight = renderedWidth * (imageHeight / imageWidth);
          const originX = (width - renderedWidth) * (backgroundX / 100);
          const originY = (height - renderedHeight) * (backgroundY / 100);

          gl.viewport(0, 0, width, height);
          gl.uniform2f(uniforms.uvScale, width / renderedWidth, height / renderedHeight);
          gl.uniform2f(
            uniforms.backgroundOffset,
            -(originX - currentOffsetX * dpr) / renderedWidth,
            -(originY - currentOffsetY * dpr) / renderedHeight,
          );
          gl.uniform2f(
            uniforms.subjectOffset,
            -(originX + currentOffsetX * dpr) / renderedWidth,
            -(originY + (currentOffsetY + parallaxOffset) * dpr) / renderedHeight,
          );
          gl.uniform1f(uniforms.transitionTime, Math.max(0, (elapsedSeconds % 10) - 5));
          gl.uniform2f(uniforms.resolution, width, height);
          gl.uniform1f(uniforms.tileSize, tileSize * dpr);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }

        animationFrame = requestAnimationFrame(renderFrame);
      }

      void (async () => {
        try {
          const [vertexSource, fragmentSource] = await Promise.all([
            readShader('/shaders/background.vsh'),
            readShader('/shaders/background.fsh'),
          ]);
          if (disposed) return;

          const vertexShader = compileShader(gl.VERTEX_SHADER, vertexSource);
          const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource);
          program = gl.createProgram();
          if (!program) throw new Error('Unable to create a WebGL program.');
          gl.attachShader(program, vertexShader);
          gl.attachShader(program, fragmentShader);
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            throw new Error(`Shader linking failed: ${gl.getProgramInfoLog(program)}`);
          }
          gl.useProgram(program);

          vertexArray = gl.createVertexArray();
          vertexBuffer = gl.createBuffer();
          if (!vertexArray || !vertexBuffer) throw new Error('Unable to create WebGL geometry buffers.');
          gl.bindVertexArray(vertexArray);
          gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 3, -1, -1, 3]),
            gl.STATIC_DRAW,
          );
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

          uniforms.texture0 = gl.getUniformLocation(program, 'u_tex0');
          uniforms.texture1 = gl.getUniformLocation(program, 'u_tex1');
          uniforms.texture2 = gl.getUniformLocation(program, 'u_tex2');
          uniforms.texture3 = gl.getUniformLocation(program, 'u_tex3');
          uniforms.uvScale = gl.getUniformLocation(program, 'u_uvScale');
          uniforms.backgroundOffset = gl.getUniformLocation(program, 'u_bgUVOffset');
          uniforms.subjectOffset = gl.getUniformLocation(program, 'u_subjUVOffset');
          uniforms.transitionTime = gl.getUniformLocation(program, 'u_transitionTime');
          uniforms.resolution = gl.getUniformLocation(program, 'u_resolution');
          uniforms.tileSize = gl.getUniformLocation(program, 'u_tileSize');

          const textureUniforms = [
            uniforms.texture0,
            uniforms.texture1,
            uniforms.texture2,
            uniforms.texture3,
          ];
          textureUniforms.forEach((uniform, unit) => {
            gl.uniform1i(uniform, unit);
            const texture = gl.createTexture();
            if (!texture) throw new Error('Unable to create a WebGL texture.');
            textures.push(texture);
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              gl.RGBA,
              1,
              1,
              0,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              new Uint8Array([0, 0, 0, 0]),
            );
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          });

          try {
            resizeObserver.observe(canvas, { box: 'device-pixel-content-box' });
          } catch {
            resizeObserver.observe(canvas);
          }
          intersectionObserver.observe(canvas);
          document.addEventListener('visibilitychange', handleVisibilityChange);
          window.addEventListener('pagehide', dispose, { once: true });

          const firstScene = await loadScene(playlist[0]);
          const secondScene = await loadScene(playlist[1] ?? playlist[0]);
          if (disposed) return;
          imageWidth = firstScene.background.width;
          imageHeight = firstScene.background.height;
          uploadLayer(0, firstScene.background);
          uploadLayer(1, firstScene.subject);
          uploadLayer(2, secondScene.background);
          uploadLayer(3, secondScene.subject);

          background.classList.add('has-webgl');
          syncRenderLoop();
        } catch (error) {
          fail(error);
        }
      })();
  } else if (!reducedMotion) {
    console.warn('WebGL 2 is unavailable. Using the CSS background animation.');
  }
}

document.addEventListener('astro:before-swap', () => {
  cleanupBackground?.();
  cleanupBackground = undefined;
  activeBackground = null;
});
document.addEventListener('astro:page-load', initializeHomeBackground);
initializeHomeBackground();
