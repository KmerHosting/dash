import { render } from "solid-js/web";
import "./styles";
import { App } from "./app/app";
import { installStaleReload } from "@/lib/stale-reload";

installStaleReload();

render(() => <App />, document.getElementById("root")!);
