'use client'

import { createColumnHelper, tableFeatures, useTable } from '@tanstack/react-table'
import { CarrotIcon, PencilIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { ItemThumb } from '@/components/item-thumb'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { ItemRow } from '../schemas'
import { AddItemButton } from './add-item-button'
import { ItemDialog } from './item-dialog'

const features = tableFeatures({})
const column = createColumnHelper<typeof features, ItemRow>()
const columns = column.columns([
  column.accessor('name', {
    header: 'Item',
    cell: ({ row }) => (
      <div className="flex items-center gap-3">
        <ItemThumb name={row.original.name} photoUrl={row.original.photoUrl} />
        <span className="font-medium">{row.original.name}</span>
      </div>
    ),
  }),
  column.accessor('unit', {
    header: 'Sold per',
    cell: ({ row }) => (
      <>
        {row.original.unit}
        {row.original.unit === 'kg' && row.original.gramsPerPiece !== null && (
          <span className="text-muted-foreground"> · ≈ {row.original.gramsPerPiece} g per piece</span>
        )}
      </>
    ),
  }),
  column.accessor('active', {
    header: 'Status',
    cell: (info) =>
      info.getValue() ? <Badge variant="soft">Active</Badge> : <Badge variant="outline">Inactive</Badge>,
  }),
  column.display({
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <ItemDialog item={row.original} trigger={<Button variant="outline" size="sm" />}>
        <PencilIcon />
        Edit
        <span className="sr-only">{row.original.name}</span>
      </ItemDialog>
    ),
  }),
])

export function ItemsTable({ items }: { items: ItemRow[] }) {
  const table = useTable({ features, columns, data: items, getRowId: (item) => item.id })

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<CarrotIcon />}
        title="No items yet"
        description="Add the first item you sell. You set its price each week."
        action={<AddItemButton />}
      />
    )
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id} className={cell.column.id === 'actions' ? 'text-right' : ''}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
