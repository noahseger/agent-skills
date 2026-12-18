// Written by em types from what the model declares, so d is typed. Do not edit.
import type { Actor, Command, Event, Field, View } from "#em"

declare module "#em" {
  interface Registry {
    AddItem: Command<"AddItem", { aggregateId: Field<string, "uuid">; itemId: Field<string, "uuid">; productId: Field<string, "uuid">; price: Field<number> }>
    ArchiveItem: Command<"ArchiveItem", { aggregateId: Field<string, "uuid">; productId: Field<string, "uuid"> }>
    ArchivedItems: View<"ArchivedItems", { aggregateId: Field<string, "uuid">; itemId: Field<string, "uuid", true> }, false>
    CartCreated: Event<"CartCreated", { aggregateId: Field<string, "uuid"> }>
    CartsWithProducts: View<"CartsWithProducts", { aggregateId: Field<string, "uuid", true>; productId: Field<string, "uuid", true>; itemId: Field<string, "uuid"> }, false>
    ChangePrice: Command<"ChangePrice", { productId: Field<string, "uuid">; oldPrice: Field<number>; newPrice: Field<number> }>
    CreateCart: Command<"CreateCart", { aggregateId: Field<string, "uuid"> }>
    ItemAdded: Event<"ItemAdded", { aggregateId: Field<string, "uuid">; itemId: Field<string, "uuid">; productId: Field<string, "uuid">; price: Field<number> }>
    ItemArchived: Event<"ItemArchived", { aggregateId: Field<string, "uuid">; itemId: Field<string, "uuid"> }>
    PriceChanged: Event<"PriceChanged", { productId: Field<string, "uuid">; oldPrice: Field<number>; newPrice: Field<number> }>
    User: Actor
  }
}
//# sourceMappingURL=d.d.ts.map
