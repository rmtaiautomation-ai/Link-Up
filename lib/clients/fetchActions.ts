"use server";

import { getClients } from "./queries";
import type { Client } from "./types";

export async function fetchClientsAction(archived: boolean): Promise<Client[]> {
  return await getClients({ archived });
}
