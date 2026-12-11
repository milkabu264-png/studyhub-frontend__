// Перетаскивание задачи-«бревна» в костёр (п. 1.6.2).
//
// Сделано на pointer-событиях, а не на HTML5 drag-and-drop:
// так перетаскивание работает и мышью, и пальцем на сенсорном экране,
// а отпущенное мимо бревно плавно возвращается на место.

type HoverListener = (isOver: boolean) => void;

interface FireZone {
  element: HTMLElement;
  onHover: HoverListener;
}

//костёр на странице один — он регистрирует себя как место, куда можно бросить бревно
let fireZone: FireZone | null = null;

export function registerFireZone(element: HTMLElement, onHover: HoverListener) {
  fireZone = { element, onHover };

  return () => {
    if (fireZone?.element === element) {
      fireZone = null;
    }
  };
}

function isOverFire(x: number, y: number): boolean {
  if (!fireZone) {
    return false;
  }

  const rect = fireZone.element.getBoundingClientRect();
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

//«бревно», которое летит за курсором: полоска с названием задачи
function createLog(title: string): HTMLElement {
  const log = document.createElement("div");
  log.className = "log-ghost";
  log.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.textContent = title;
  log.append(label);

  document.body.append(log);
  return log;
}

function placeLog(log: HTMLElement, x: number, y: number) {
  log.style.left = `${x - log.offsetWidth / 2}px`;
  log.style.top = `${y - log.offsetHeight / 2}px`;
}

const DRAG_THRESHOLD_PX = 6;

interface LogDragOptions {
  title: string;
  //откуда взяли задачу — туда вернётся бревно, если его отпустили мимо
  source: HTMLElement;
  onDrop: () => Promise<boolean>;
  onDragChange?: (isDragging: boolean) => void;
}

//вызывается на pointerdown строки задачи
export function startLogDrag(event: PointerEvent, options: LogDragOptions) {
  const { pointerId } = event;
  const startX = event.clientX;
  const startY = event.clientY;

  let log: HTMLElement | null = null;
  let over = false;
  let lastX = startX;
  let lastY = startY;
  let frame = 0;

  function updateHover() {
    const next = isOverFire(lastX, lastY);
    if (next === over) return;
    over = next;
    fireZone?.onHover(over);
  }

  function scrollNearEdge() {
    const edge = 56;
    const below = lastY - (window.innerHeight - edge);
    const above = lastY - edge;
    if (below > 0) window.scrollBy(0, Math.min(20, below / 3));
    else if (above < 0) window.scrollBy(0, Math.max(-20, above / 3));
    updateHover();
    frame = window.requestAnimationFrame(scrollNearEdge);
  }

  function handleMove(moveEvent: PointerEvent) {
    if (moveEvent.pointerId !== pointerId) {
      return;
    }

    if (!log) {
      //маленькое движение — это ещё клик, а не перетаскивание
      if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < DRAG_THRESHOLD_PX) {
        return;
      }

      log = createLog(options.title);
      document.body.classList.add("is-dragging-log");
      options.onDragChange?.(true);
      frame = window.requestAnimationFrame(scrollNearEdge);
    }

    moveEvent.preventDefault();
    lastX = moveEvent.clientX;
    lastY = moveEvent.clientY;
    placeLog(log, lastX, lastY);
    updateHover();
  }

  function handleEnd(endEvent: PointerEvent) {
    if (endEvent.pointerId !== pointerId) {
      return;
    }

    window.removeEventListener("pointermove", handleMove);
    window.removeEventListener("pointerup", handleEnd);
    window.removeEventListener("pointercancel", handleEnd);

    if (!log) {
      return;
    }

    window.cancelAnimationFrame(frame);
    const ghost = log;

    document.body.classList.remove("is-dragging-log");
    fireZone?.onHover(false);
    options.onDragChange?.(false);

    if (endEvent.type === "pointerup" && isOverFire(endEvent.clientX, endEvent.clientY)) {
      ghost.style.visibility = "hidden";
      void options.onDrop().then((completed) => {
        if (completed) ghost.remove();
        else returnLog(ghost);
      }, () => returnLog(ghost));
    } else {
      returnLog(ghost);
    }
  }

  function returnLog(ghost: HTMLElement) {
    if (!options.source.isConnected || prefersReducedMotion()) {
      ghost.remove();
      return;
    }
    ghost.style.visibility = "visible";
    const from = ghost.getBoundingClientRect();
    const to = options.source.getBoundingClientRect();

    const animation = ghost.animate(
      [
        { transform: "translate(0, 0)", opacity: 1 },
        {
          transform: `translate(${to.left + to.width / 2 - (from.left + from.width / 2)}px, ${
            to.top + to.height / 2 - (from.top + from.height / 2)
          }px)`,
          opacity: 0.2,
        },
      ],
      { duration: prefersReducedMotion() ? 0 : 280, easing: "ease-in" },
    );

    void animation.finished.finally(() => ghost.remove()).catch(() => undefined);
  }

  window.addEventListener("pointermove", handleMove, { passive: false });
  window.addEventListener("pointerup", handleEnd);
  window.addEventListener("pointercancel", handleEnd);
}

//галочка «Выполнено»: бревно само улетает в костёр
export function flyLogToFire(source: HTMLElement, title: string): Promise<void> {
  if (!fireZone || prefersReducedMotion()) {
    return Promise.resolve();
  }

  const log = createLog(title);
  const from = source.getBoundingClientRect();
  const to = fireZone.element.getBoundingClientRect();

  placeLog(log, from.left + from.width / 2, from.top + from.height / 2);

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height * 0.4 - (from.top + from.height / 2);

  const animation = log.animate(
    [
      { transform: "translate(0, 0) rotate(0deg) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) rotate(-12deg) scale(0.85)`, opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) rotate(-20deg) scale(0.4)`, opacity: 0 },
    ],
    { duration: 650, easing: "ease-in-out" },
  );

  return animation.finished.then(() => undefined, () => undefined).finally(() => log.remove());
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
