process.on('message', (message) => {
  if (message && message.type === 'call' && process.send) {
    if (message.args?.[0] === 'exit') {
      setTimeout(() => process.exit(0), 10);
      return;
    }

    if (message.args?.[0] === 'stdio') {
      process.send({
        type: 'resolve',
        id: message.id,
        value: {
          stdinIsTTY: Boolean(process.stdin.isTTY),
          stdoutIsTTY: Boolean(process.stdout.isTTY),
          stderrIsTTY: Boolean(process.stderr.isTTY),
        },
      });
      return;
    }

    if (message.args?.[0] === 'write') {
      const size = message.args?.[1] || 0;
      process.stdout.write('x'.repeat(size), () => {
        process.send({
          type: 'resolve',
          id: message.id,
          value: size,
        });
      });
      return;
    }

    process.send({
      type: 'resolve',
      id: message.id,
      value: process.pid,
    });
  }
});
