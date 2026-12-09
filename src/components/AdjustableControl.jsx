
import React, { useRef } from "react";

export default function AdjustableControl({
  id,
  editing,
  position,
  onChange,
  children,
}) {
  const dragRef = useRef(null);

  const startDrag = (e, action) => {
    if (!editing) return;

    e.preventDefault();
    e.stopPropagation();

    const stage = e.currentTarget.closest(".controller-stage");
    if (!stage) return;

    const rect = stage.getBoundingClientRect();

    dragRef.current = {
      action,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      stageWidth: rect.width,
      stageHeight: rect.height,
      left: position.left,
      top: position.top,
      width: position.width,
    };

    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const moveDrag = (e) => {
    const drag = dragRef.current;

    if (!editing || !drag || drag.pointerId !== e.pointerId) {
      return;
    }

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (drag.action === "move") {
      onChange({
        ...position,
        left: Math.max(
          2,
          Math.min(
            98,
            drag.left + (dx / drag.stageWidth) * 100
          )
        ),
        top: Math.max(
          2,
          Math.min(
            98,
            drag.top + (dy / drag.stageHeight) * 100
          )
        ),
      });
    }

    if (drag.action === "resize") {
      onChange({
        ...position,
        width: Math.max(
          55,
          Math.min(420, drag.width + dx)
        ),
      });
    }
  };

  const stopDrag = (e) => {
    if (
      dragRef.current &&
      dragRef.current.pointerId === e.pointerId
    ) {
      dragRef.current = null;
    }
  };

  return (
    <div
      className={`adjustable-control ${
        editing ? "adjustable-editing" : ""
      }`}
      style={{
        position: "absolute",
        left: `${position.left}%`,
        top: `${position.top}%`,
        width: `${position.width}px`,
        transform: "translate(-50%, -50%)",
        zIndex: editing ? 50 : 1,
        touchAction: editing ? "none" : "auto",
      }}
    >
      <div
        className="adjustable-content"
        style={{
          pointerEvents: editing ? "none" : "auto",
        }}
      >
        {children}
      </div>

      {editing && (
        <>
          <div
            className="adjustable-drag-area"
            onPointerDown={(e) => startDrag(e, "move")}
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onLostPointerCapture={stopDrag}
          >
            {id} · DRAG
          </div>

          <div
            className="adjustable-resize"
            onPointerDown={(e) => startDrag(e, "resize")}
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onLostPointerCapture={stopDrag}
            title="Resize control"
          >
            ↘
          </div>
        </>
      )}
    </div>
  );
}
