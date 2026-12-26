import OrderList from './OrderList'

const activeFilters = [
  { value: 'pending', label: 'Order placed' },
  { value: 'confirmed', label: 'Accepted' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'ready', label: 'Ready for pickup' },
  { value: 'out_for_delivery', label: 'Out for delivery' },
]

export default function Orders() {
  return (
    <OrderList
      group="active"
      title="My Orders"
      eyebrow="YOUR ACTIVITY"
      description="View and track your ongoing food orders."
      emptyTitle="No active orders"
      emptyDescription="Your newly placed and ongoing orders will appear here."
      filters={activeFilters}
    />
  )
}