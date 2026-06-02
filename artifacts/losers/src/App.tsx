import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { RainbowKitProvider, darkTheme } from "@rainbow-me/rainbowkit";
import "@rainbow-me/rainbowkit/styles.css";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { wagmiConfig } from "@/lib/wagmi";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Stake from "@/pages/stake";
import Docs from "@/pages/docs";
import Leaderboard from "@/pages/leaderboard";
import Lore from "@/pages/lore";
import Locker from "@/pages/locker";
import Locks from "@/pages/locks";
import Vesting from "@/pages/vesting";

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/stake" component={Stake} />
      <Route path="/locker" component={Locker} />
      <Route path="/locks" component={Locks} />
      <Route path="/vesting" component={Vesting} />
      <Route path="/leaderboard" component={Leaderboard} />
      <Route path="/docs" component={Docs} />
      <Route path="/lore" component={Lore} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          theme={darkTheme({
            accentColor: "#8b5cf6",
            accentColorForeground: "white",
            borderRadius: "large",
            fontStack: "system",
          })}
        >
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export default App;
