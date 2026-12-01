import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterEach,
} from "vitest";
import * as Blockly from "blockly";
import { setupBlockly } from "../src/blocks/setup.js";
import { createRunner } from "../src/runner.js";

const apiMock = () => ({
  jabutiPF: vi.fn(),
  jabutiPT: vi.fn(),
  jabutiPD: vi.fn(),
  jabutiPE: vi.fn(),
  setColor: vi.fn(),
  highlightBlock: vi.fn(),
});
const program = (ws, ...types) => {
  let prev;
  for (const t of types) {
    const b = ws.newBlock(t);
    if (prev) prev.nextConnection.connect(b.previousConnection);
    prev = b;
  }
};

beforeAll(() => setupBlockly());
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("runner", () => {
  it("runs a program step by step and finishes", () => {
    const ws = new Blockly.Workspace();
    program(ws, "pf", "pf", "pt");
    const api = apiMock();
    const onStart = vi.fn();
    const onFinish = vi.fn();
    const r = createRunner({
      workspace: ws,
      api,
      speedMs: 10,
      onStart,
      onFinish,
    });
    r.run();
    expect(onStart).toHaveBeenCalledOnce();
    expect(r.isRunning()).toBe(true);
    vi.runAllTimers();
    expect(api.jabutiPF).toHaveBeenCalledTimes(2);
    expect(api.jabutiPT).toHaveBeenCalledOnce();
    expect(api.highlightBlock).toHaveBeenLastCalledWith(null);
    expect(onFinish).toHaveBeenCalledWith({ error: null });
    expect(r.isRunning()).toBe(false);
  });
  it("passes numbers to turns and strings to setColor", () => {
    const ws = new Blockly.Workspace();
    const pd = ws.newBlock("pd");
    pd.setFieldValue(45, "angulo");
    const api = apiMock();
    createRunner({ workspace: ws, api, speedMs: 1 }).run();
    vi.runAllTimers();
    expect(api.jabutiPD).toHaveBeenCalledWith(45);

    const ws2 = new Blockly.Workspace();
    const color = ws2.newBlock("color");
    const text = ws2.newBlock("text");
    text.setFieldValue("abc", "TEXT");
    color.getInput("NAME").connection.connect(text.outputConnection);
    const api2 = apiMock();
    createRunner({ workspace: ws2, api: api2, speedMs: 1 }).run();
    vi.runAllTimers();
    expect(api2.setColor).toHaveBeenCalledWith("abc");
  });
  it("stop cancels the pending step (Parar Execução)", () => {
    const ws = new Blockly.Workspace();
    program(ws, "pf", "pf", "pf", "pf", "pf");
    const api = apiMock();
    const onFinish = vi.fn();
    const r = createRunner({ workspace: ws, api, speedMs: 100, onFinish });
    r.run();
    vi.advanceTimersByTime(150);
    r.stop();
    const calls = api.jabutiPF.mock.calls.length;
    vi.runAllTimers();
    expect(api.jabutiPF).toHaveBeenCalledTimes(calls);
    expect(onFinish).toHaveBeenCalledWith({ stopped: true });
    expect(r.isRunning()).toBe(false);
  });
  it("finishes immediately on an empty workspace (Review Focus 4)", () => {
    const onFinish = vi.fn();
    createRunner({
      workspace: new Blockly.Workspace(),
      api: apiMock(),
      onFinish,
    }).run();
    vi.runAllTimers();
    expect(onFinish).toHaveBeenCalledWith({ error: null });
  });
  it("reports a runtime error and still finishes (Review Focus 3)", () => {
    const ws = new Blockly.Workspace();
    program(ws, "pf");
    const api = apiMock();
    api.jabutiPF.mockImplementation(() => {
      throw new Error("boom");
    });
    const onFinish = vi.fn();
    const r = createRunner({ workspace: ws, api, speedMs: 1, onFinish });
    r.run();
    vi.runAllTimers();
    expect(onFinish).toHaveBeenCalledOnce();
    expect(onFinish.mock.calls[0][0].error).toBeInstanceOf(Error);
    expect(r.isRunning()).toBe(false);
  });
  it("calls injected timers unbound (browser Illegal invocation)", () => {
    const ws = new Blockly.Workspace();
    program(ws, "pf");
    const guard = (fn) =>
      function (...a) {
        if (this !== undefined && this !== globalThis)
          throw new TypeError("Illegal invocation");
        return fn(...a);
      };
    const timers = {
      setTimeout: guard(setTimeout),
      clearTimeout: guard(clearTimeout),
    };
    const onFinish = vi.fn();
    createRunner({
      workspace: ws,
      api: apiMock(),
      speedMs: 1,
      onFinish,
      timers,
    }).run();
    vi.runAllTimers();
    expect(onFinish).toHaveBeenCalledWith({ error: null });
  });
});

describe("runner turbo", () => {
  it("needs far fewer ticks when speed is zero or negative (turbo)", () => {
    const ticksFor = (speedMs) => {
      const ws = new Blockly.Workspace();
      program(ws, "pf", "pf", "pf", "pf", "pf", "pf", "pf", "pf");
      const api = apiMock();
      let ticks = 0;
      const timers = {
        setTimeout: (fn, ms) => {
          ticks++;
          return setTimeout(fn, ms);
        },
        clearTimeout,
      };
      const r = createRunner({ workspace: ws, api, speedMs, timers });
      r.run();
      vi.runAllTimers();
      expect(api.jabutiPF).toHaveBeenCalledTimes(8);
      expect(r.isRunning()).toBe(false);
      return ticks;
    };
    const normal = ticksFor(1);
    const turbo = ticksFor(-45); // slider at 100 → 55 - 100 → 10 steps per tick
    expect(normal).toBeGreaterThan(20);
    expect(turbo).toBeLessThanOrEqual(Math.ceil(normal / 10) + 1);
  });

  it("keeps one step per tick at positive speeds", () => {
    const ws = new Blockly.Workspace();
    program(ws, "pf", "pf", "pf");
    const api = apiMock();
    const r = createRunner({ workspace: ws, api, speedMs: 100 });
    r.run();
    vi.advanceTimersByTime(100);
    expect(api.jabutiPF.mock.calls.length).toBeLessThanOrEqual(1);
    vi.runAllTimers();
    expect(api.jabutiPF).toHaveBeenCalledTimes(3);
  });
});

describe("runner sandbox API names", () => {
  it("a user variable named after an API function does not shadow it", () => {
    const ws = new Blockly.Workspace();
    const v = ws.getVariableMap().createVariable("setColor");
    const set = ws.newBlock("variables_set");
    set.setFieldValue(v.getId(), "VAR");
    set
      .getInput("VALUE")
      .connection.connect(ws.newBlock("math_number").outputConnection);
    const colour = ws.newBlock("color");
    set.nextConnection.connect(colour.previousConnection);
    const api = apiMock();
    const onFinish = vi.fn();
    createRunner({ workspace: ws, api, speedMs: 1, onFinish }).run();
    vi.runAllTimers();
    expect(onFinish).toHaveBeenCalledWith({ error: null });
    expect(api.setColor).toHaveBeenCalledWith("#FFFFFF");
  });
});
