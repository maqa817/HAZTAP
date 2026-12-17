import { createContext, useContext } from "react";
import type { State } from "../shared/domain";
export type PageAPI = {
  state: State;
  go: (path: string, replace?: boolean) => void;
  act: (op: string, body: Record<string, unknown>) => Promise<boolean>;
  login: (id: string) => Promise<boolean>;
  logout: () => Promise<void>;
  busy: boolean;
  error: string;
  notice: (message: string) => void;
  reload: () => Promise<void>;
  account: (stay?: boolean, teacher?: boolean) => void;
  url: URL;
  backSearch: string;
};
export const Context = createContext<PageAPI>(null!);
export const useApp = () => useContext(Context);
