import { Header } from "./components/Header";
import { GraphCanvas } from "./components/GraphCanvas";
import { ChatPanel } from "./components/ChatPanel";

function App() {
  return (
    <div className="h-screen flex flex-col bg-zinc-950 text-zinc-50 overflow-hidden">
      <Header />
      <div className="flex flex-1 overflow-hidden">
        <GraphCanvas />
        <ChatPanel />
      </div>
    </div>
  );
}

export default App;
