import cluster from "node:cluster"
import { join } from "node:path"
import "./config/load-env"
import { apiProcesses } from "./config/processes"
import { superviseProcesses } from "./supervisor"

const processes = apiProcesses()

if (processes === 1) {
  void import("./main.js")
} else {
  cluster.setupPrimary({ exec: join(__dirname, "main.js") })
  superviseProcesses(cluster, processes, process)
}
