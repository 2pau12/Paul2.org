# how much of one processor core a stream needs: taskset -c 0 cost.py W H FPS PRESET KBPS DATA ; draws 6 s out of every scene and sends them through the encoder
import sys, resource; from film import *
W, H, fps = map(int, sys.argv[1:4]); pre, rate = sys.argv[4:6]
d = pickle.load(open(sys.argv[6], 'rb')); show = Show(W, H, fps, REPO, GROUND); P = program(show, d); ts = []
for a, b, s, _ in P.parts: P.frame(a + .5); ts += [a + 2 + i / fps for i in range(3 * fps)] + [b - 4 + i / fps for i in range(3 * fps)]
ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(fps), '-i', '-', '-r', '30', '-c:v', 'libx264', '-preset', pre, '-b:v', rate, '-maxrate', rate, '-bufsize', rate, '-threads', '1', '-pix_fmt', 'yuv420p', '-g', '60', '-f', 'flv', '/dev/null'], stdin=subprocess.PIPE)
c = time.process_time()
for t in ts: ff.stdin.write(P.frame(t).tobytes())
c = time.process_time() - c; ff.stdin.close(); ff.wait(); e = resource.getrusage(resource.RUSAGE_CHILDREN); secs = len(ts) / fps
print(W, H, fps, pre, f'drawing {c / secs * 100:.0f} %, encoding {(e.ru_utime + e.ru_stime) / secs * 100:.0f} % of one core, memory {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024} + {e.ru_maxrss // 1024} MB')
