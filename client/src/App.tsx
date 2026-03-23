import { Header } from "./components/Header";
import { GraphCanvas } from "./components/GraphCanvas";
import { ChatPanel } from "./components/ChatPanel";

function App() {
  return (
    <div
      className="h-screen flex flex-col overflow-hidden"
      style={{ background: "#f9f8f5", color: "#18130f" }}
    >
      <Header />
      <div className="flex flex-1 overflow-hidden">
        <GraphCanvas />
        <ChatPanel />
      </div>
    </div>
  );
}

export default App;
