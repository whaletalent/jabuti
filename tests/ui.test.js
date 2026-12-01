// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { bindUi } from "../src/ui.js";

const dom = () => {
  document.body.innerHTML = `
    <button id="play"></button><button id="stop" disabled></button>
    <button id="undo"></button><button id="redo"></button>
    <input id="velocidade" type="range" value="25"><input id="passo" type="range" value="8"><output id="passo-valor">8</output>
    <div id="preloader"></div><button id="lang"></button>
    <div id="app"><div id="welcome"><button id="start"></button></div><div id="behind"></div></div>`;
};
const deps = () => ({
  runner: { run: vi.fn(), stop: vi.fn(), setSpeed: vi.fn() },
  workspace: { undo: vi.fn() },
  scene: { resetScene: vi.fn() },
  turtle: { step: 8 },
});

describe("ui", () => {
  it("toggles buttons with setRunning", () => {
    dom();
    const ui = bindUi(deps());
    ui.setRunning(true);
    expect(document.getElementById("play").disabled).toBe(true);
    expect(document.getElementById("stop").disabled).toBe(false);
    ui.setRunning(false);
    expect(document.getElementById("play").disabled).toBe(false);
    expect(document.getElementById("stop").disabled).toBe(false);
    document.getElementById("stop").click();
    expect(document.getElementById("stop").disabled).toBe(true);
  });
  it("maps the speed slider to 55 - value and the step slider to the turtle", () => {
    dom();
    const d = deps();
    bindUi(d);
    expect(d.runner.setSpeed).toHaveBeenCalledWith(30);
    expect(d.turtle.step).toBe(8);
    const v = document.getElementById("velocidade");
    v.value = "50";
    v.dispatchEvent(new Event("input"));
    expect(d.runner.setSpeed).toHaveBeenCalledWith(5);
    const p = document.getElementById("passo");
    p.value = "12";
    p.dispatchEvent(new Event("input"));
    expect(d.turtle.step).toBe(12);
    expect(document.getElementById("passo-valor").textContent).toBe("12");
  });
  it("stop resets the scene and undo/redo map to workspace.undo", () => {
    dom();
    const d = deps();
    const ui = bindUi(d);
    ui.setRunning(true);
    document.getElementById("stop").click();
    expect(d.runner.stop).toHaveBeenCalledOnce();
    expect(d.scene.resetScene).toHaveBeenCalledOnce();
    document.getElementById("redo").click();
    expect(d.workspace.undo).toHaveBeenCalledWith(true);
  });

  it("start hides the welcome dialog and the language button calls back", () => {
    dom();
    const d = deps();
    const onToggleLang = vi.fn();
    bindUi({ ...d, onToggleLang });
    document.getElementById("start").click();
    expect(document.getElementById("welcome").style.display).toBe("none");
    document.getElementById("lang").click();
    expect(onToggleLang).toHaveBeenCalledOnce();
  });

  it("keeps the app behind the welcome dialog inert until it is dismissed", () => {
    dom();
    bindUi(deps());
    const behind = document.getElementById("behind");
    expect(behind.inert).toBe(true);
    document
      .getElementById("welcome")
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.getElementById("welcome").style.display).toBe("none");
    expect(behind.inert).toBe(false);
    expect(document.activeElement.id).toBe("play");
  });

  it("does not make the app inert when the welcome dialog starts hidden", () => {
    dom();
    document.getElementById("welcome").style.display = "none";
    bindUi(deps());
    expect(document.getElementById("behind").inert).not.toBe(true);
  });

  it("moves keyboard focus off Run and Stop before disabling them", () => {
    dom();
    const ui = bindUi(deps());
    const play = document.getElementById("play");
    play.focus();
    ui.setRunning(true);
    expect(document.activeElement.id).toBe("stop");
    ui.setRunning(false);
    document.getElementById("stop").click();
    expect(document.activeElement.id).toBe("play");
  });
});
