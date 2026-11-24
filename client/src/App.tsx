/**
 * Visual direction: Precision Intelligence Workspace — quiet ivory canvas, deep-navy operating rail,
 * and Velora Violet as the deliberate signal colour. Layout prioritises scan speed over ornament.
 */
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import AnalyticsCenter from "./pages/AnalyticsCenter";
import AlertCenter from "./pages/AlertCenter";
import Customers from "./pages/Customers";
import DatasetSetup from "./pages/DatasetSetup";
import Home from "./pages/Home";
import Journeys from "./pages/Journeys";
import ModuleStatus from "./pages/ModuleStatus";
import Predictions from "./pages/Predictions";
import Segments from "./pages/Segments";
import Campaigns from "./pages/Campaigns";
import InvestigatorPage from "./pages/InvestigatorPage";
import Settings from "./pages/Settings";

function Router() {
  // make sure to consider if you need authentication for certain routes
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/customers" component={Customers} />
      <Route path="/segments" component={Segments} />
      <Route path="/investigate" component={InvestigatorPage} />
      <Route path="/journeys" component={Journeys} />
      <Route path="/analytics" component={AnalyticsCenter} />
      <Route path="/predictions" component={Predictions} />
      <Route path="/alerts" component={AlertCenter} />
      <Route path="/campaigns" component={Campaigns} />
      <Route path="/actions" component={Campaigns} />
      <Route path="/reports">{() => <ModuleStatus kind="reports" />}</Route>
      <Route path="/data" component={DatasetSetup} />
      <Route path="/settings" component={Settings} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster position="top-right" richColors />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
