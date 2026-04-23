import { configureStore } from "@reduxjs/toolkit";

import { cadenceApi } from "./api/cadenceApi";

export const store = configureStore({
  reducer: {
    [cadenceApi.reducerPath]: cadenceApi.reducer,
  },
  middleware: (gDM) => gDM().concat(cadenceApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
