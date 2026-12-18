import { unstableSetRender } from "antd";
import { createRoot, type Root } from "react-dom/client";

/**
 * antd 5 renders `message`, `notification` and `Modal.confirm` (static calls)
 * through the legacy ReactDOM.render, which React 19 removed: without this,
 * they silently show nothing. https://u.ant.design/v5-for-19
 */
unstableSetRender((node, container) => {
  const host = container as Element & { _movyxRoot?: Root };
  host._movyxRoot ??= createRoot(host);
  const root = host._movyxRoot;
  root.render(node);
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.unmount();
    delete host._movyxRoot;
  };
});
