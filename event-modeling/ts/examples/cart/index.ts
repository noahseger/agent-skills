import { d, m, t } from "#em"

export default m.model("Shopping cart")

m.actor("User")

m.command("CreateCart", { aggregateId: t.uuid() })
m.event("CartCreated", { aggregateId: t.uuid() })

m.command("AddItem", {
  aggregateId: t.uuid(),
  itemId: t.uuid(),
  productId: t.uuid(),
  price: t.number(),
})
m.event("ItemAdded", {
  aggregateId: t.uuid(),
  itemId: t.uuid(),
  productId: t.uuid(),
  price: t.number(),
})

m.command("ChangePrice", { productId: t.uuid(), oldPrice: t.number(), newPrice: t.number() })
m.event("PriceChanged", { productId: t.uuid(), oldPrice: t.number(), newPrice: t.number() })

m.view("CartsWithProducts", {
  aggregateId: t.uuid().key(),
  productId: t.uuid().key(),
  itemId: t.uuid(),
})

m.command("ArchiveItem", { aggregateId: t.uuid(), productId: t.uuid() })
m.event("ItemArchived", { aggregateId: t.uuid(), itemId: t.uuid() })

m.view("ArchivedItems", { aggregateId: t.uuid(), itemId: t.uuid().key() })

const cartId = "11111111-1111-4111-8111-111111111111"
const productId = "33333333-3333-4333-8333-333333333333"
const itemId = "44444444-4444-4444-8444-444444444444"
const added = d.ItemAdded({ aggregateId: cartId, itemId, productId, price: 10 })

m.slice()
  .command(d.CreateCart)
  .event(d.CartCreated)
  .actor(d.User)
  .spec("A cart is created", {
    when: d.CreateCart({ aggregateId: cartId }),
    then: d.CartCreated({ aggregateId: cartId }),
  })

m.slice()
  .command(d.AddItem)
  .event(d.ItemAdded)
  .actor(d.User)
  .spec("An item is added", {
    when: d.AddItem({ aggregateId: cartId, itemId, productId, price: 10 }),
    then: added,
  })

m.slice()
  .command(d.ChangePrice)
  .event(d.PriceChanged)
  .actor(d.User)
  .spec("A price changes", {
    when: d.ChangePrice({ productId, oldPrice: 10, newPrice: 12 }),
    then: d.PriceChanged({ productId, oldPrice: 10, newPrice: 12 }),
  })

m.slice()
  .view(d.CartsWithProducts)
  .event(d.ItemAdded)
  .spec("An added item is in its cart", {
    given: added,
    then: d.CartsWithProducts({ aggregateId: cartId, productId, itemId }),
  })

// The processor finds all carts with the product. Each command looks up one cart's item.
m.slice("ArchiveItemScheduler")
  .automation(d.PriceChanged)
  .query(d.CartsWithProducts, "productId")
  .command(d.ArchiveItem)
  .query(d.CartsWithProducts, (c) => ({
    aggregateId: c.ArchiveItem.aggregateId,
    productId: c.ArchiveItem.productId,
  }))
  .event(d.ItemArchived)
  .spec("A price change archives the item", {
    given: [
      d.CartCreated({ aggregateId: cartId }),
      added,
      d.PriceChanged({ productId, oldPrice: 10, newPrice: 12 }),
    ],
    when: d.ArchiveItem({ aggregateId: cartId, productId }),
    then: d.ItemArchived({ aggregateId: cartId, itemId }),
  })

m.slice()
  .view(d.ArchivedItems)
  .event(d.ItemArchived)
  .actor(d.User)
  .spec("An archived item is listed", {
    given: d.ItemArchived({ aggregateId: cartId, itemId }),
    then: d.ArchivedItems({ aggregateId: cartId, itemId }),
  })
