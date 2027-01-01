import { render } from "solid-js/web";
import "./styles";
import { App } from "./app/app";
import { installStaleReload } from "@/lib/stale-reload";
import { installReferral } from "@/lib/referral";
import { installUsageStatistics } from "@/lib/usage";

installStaleReload();
installReferral();
installUsageStatistics();

render(() => <App />, document.getElementById("root")!);
