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

    process.send({
      type: 'resolve',
      id: message.id,
      value: process.pid,
    });
  }
});
