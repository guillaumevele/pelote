"""Runs a command in a terminal, like a person: drive.py '<steps as JSON>' command...
Each step is [text to wait for, keys, seconds to wait first, command that must succeed before the keys]."""
import fcntl, json, os, pty, re, select, signal, struct, subprocess, sys, termios, time

steps, command = json.loads(sys.argv[1]), sys.argv[2:]
pid, fd = pty.fork()
if pid == 0:
    os.execvp(command[0], command)
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 40, 120, 0, 0))
seen, failed, end = '', None, time.time() + int(os.environ.get('LIMIT', '60'))
for want, keys, pause, check in steps:
    while not re.search(want, re.sub(r'\s+', '', seen), re.I):
        if time.time() > end:
            failed = f'never saw {want!r}. Last screen: ' + re.sub(r'\s+', ' ', seen)[-1500:]
            break
        if not select.select([fd], [], [], 0.2)[0]:
            continue
        try:
            data = os.read(fd, 65536)
        except OSError:
            data = b''
        if not data:
            failed = f'closed before {want!r}. Last screen: ' + re.sub(r'\s+', ' ', seen)[-1500:]
            break
        if b'\x1b[6n' in data:
            os.write(fd, b'\x1b[1;1R')
        if b'\x1b[c' in data:
            os.write(fd, b'\x1b[?62;c')
        text = re.sub(r'\x1b\][^\x07\x1b]*(\x07|\x1b\\)', '', data.decode('utf8', 'replace'))
        seen += re.sub(r'\x1b[\[(][0-9;?<>=]*[A-Za-z]', '', text)
    if failed:
        break
    time.sleep(pause)
    if check and subprocess.run(['bash', '-c', check]).returncode:
        failed = 'check failed: ' + check
        break
    seen = ''
    for key in keys:
        os.write(fd, key.encode())
        time.sleep(0.3)
# What a closed terminal sends, unless the test is about a crash.
try:
    os.kill(pid, signal.SIGKILL if os.environ.get('CRASH') else signal.SIGHUP)
except OSError:
    pass
if failed:
    sys.exit(failed)
