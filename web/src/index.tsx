import { render } from "solid-js/web";
import "./styles";
import { App } from "./app/app";
import { installStaleReload } from "@/lib/stale-reload";
import { recordVisit } from "@/lib/visits";

installStaleReload();
recordVisit();

render(() => <App />, document.getElementById("root")!);
