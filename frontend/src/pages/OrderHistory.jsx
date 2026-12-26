import OrderList from './OrderList'

const historyFilters = [
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
]

export default function OrderHistory() {
  return (
    <OrderList
      group="history"
      title="Order History"
      eyebrow="YOUR PAST ORDERS"
      description="View your previously delivered and cancelled orders."
      emptyTitle="No order history yet"
      emptyDescription="Your delivered and cancelled orders will appear here."
      filters={historyFilters}
    />
  )
}