import Interpreter from "js-interpreter";
import { javascriptGenerator } from "blockly/javascript";

const CONVERTERS = {
  jabutiPF: () => [],
  jabutiPT: () => [],
  jabutiPD: (args) => [Number(args[0])],
  jabutiPE: (args) => [Number(args[0])],
  setColor: (args) => [String(args[0])],
  highlightBlock: (args) => [args[0]],
};

// Reserve the sandbox API names once, so a user variable or function called
// e.g. "setColor" is renamed by the generator instead of shadowing the API.
javascriptGenerator.addReservedWords(
  [...Object.keys(CONVERTERS), "code"].join(","),
);

export function createRunner({
  workspace,
  api,
  speedMs = 30,
  onStart = () => {},
  onFinish = () => {},
  timers = { setTimeout, clearTimeout },
}) {
  const { setTimeout: later, clearTimeout: cancel } = timers;
  let interpreter = null;
  let timer = null;
  let running = false;
  let speed = speedMs;

  const finish = (result) => {
    running = false;
    timer = null;
    interpreter = null;
    api.highlightBlock(null);
    onFinish(result);
  };

  const step = () => {
    timer = null;
    if (!running) return;
    // speed > 0: one interpreter step every `speed` ms.
    // speed <= 0 ("turbo"): several steps per tick with no delay.
    const batch = speed > 0 ? 1 : 1 + Math.ceil(-speed / 5);
    let more = true;
    try {
      for (let i = 0; i < batch && more; i++) more = interpreter.step();
    } catch (error) {
      finish({ error });
      return;
    }
    if (more) {
      timer = later(step, Math.max(speed, 0));
    } else {
      finish({ error: null });
    }
  };

  const run = () => {
    if (running) return;
    javascriptGenerator.STATEMENT_PREFIX = "highlightBlock(%1);\n";
    const code = javascriptGenerator.workspaceToCode(workspace);
    interpreter = new Interpreter(code, (interp, globalScope) => {
      for (const [name, convert] of Object.entries(CONVERTERS)) {
        interp.setProperty(
          globalScope,
          name,
          interp.createNativeFunction((...args) => api[name](...convert(args))),
        );
      }
    });
    running = true;
    onStart();
    timer = later(step, Math.max(speed, 0));
  };

  const stop = () => {
    if (!running) return;
    if (timer !== null) cancel(timer);
    finish({ stopped: true });
  };

  return {
    run,
    stop,
    setSpeed: (ms) => {
      speed = ms;
    },
    isRunning: () => running,
  };
}
