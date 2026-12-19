import Test1

open Test1.Inventory

local instance {α β : Type} [BEq α] [BEq β] : BEq (Except α β) where
  beq first second := match first, second with
    | .ok a, .ok b => a == b
    | .error a, .error b => a == b
    | _, _ => false

private def capacity : Capacity := fun
  | 0 => 10
  | 1 => 5
  | 2 => 3
  | _ => 0

private def stock : Stock := fun
  | 0 => 6
  | 1 => 2
  | 2 => 1
  | _ => 0

private def levels (s : Stock) : Nat × Nat × Nat := (s 0, s 1, s 2)

private def snapshot (ledger : Ledger) : (Nat × Nat × Nat) × List Nat × Nat :=
  (levels ledger.stock, ledger.receipts.map (·.id), revision ledger)

private def txA : Tx := ⟨90, [.receive 0 6, .receive 1 2, .receive 2 1]⟩
private def txB : Tx := ⟨20, [.move 0 1 3]⟩
private def txEmpty : Tx := ⟨71, []⟩
private def txConflict : Tx := ⟨90, [.ship 1 99]⟩
private def txRejected : Tx := ⟨42, [.ship 0 1, .move 2 1 2]⟩
private def txRecovery : Tx := ⟨42, [.ship 0 1]⟩

#guard (applyOp capacity stock (.receive 0 4)).map levels == some (10, 2, 1)
#guard (applyOp capacity stock (.receive 0 5)).map levels == none
#guard (applyOp capacity stock (.ship 0 6)).map levels == some (0, 2, 1)
#guard (applyOp capacity stock (.ship 0 7)).map levels == none
#guard (applyOp capacity stock (.move 0 1 3)).map levels == some (3, 5, 1)
#guard (applyOp capacity stock (.move 1 0 2)).map levels == some (8, 0, 1)
#guard (applyOp capacity stock (.move 0 1 4)).map levels == none
#guard (applyOp capacity stock (.move 2 1 2)).map levels == none
#guard (applyOp capacity stock (.move 1 1 0)).map levels == none
#guard (applyOp capacity stock (.move 2 0 0)).map levels == some (6, 2, 1)
#guard (applyOp capacity stock (.receive 99 0)).map (· 99) == some 0
#guard (applyOp capacity stock (.receive 99 1)).map levels == none
#guard (applyOp capacity stock (.ship 99 0)).map levels == some (6, 2, 1)

#guard (applyBatch capacity stock []).map levels == some (6, 2, 1)
#guard (applyBatch capacity stock [.ship 0 2, .receive 0 5]).map levels == some (9, 2, 1)
#guard (applyBatch capacity stock [.receive 0 5, .ship 0 2]).map levels == none
#guard (applyBatch capacity stock txRejected.ops).map levels == none

private def afterA : Ledger := ⟨stock, [txA]⟩
#guard (submit capacity empty txA).map snapshot == .ok ((6, 2, 1), [90], 1)
#guard (submit capacity afterA txA).map snapshot == .ok ((6, 2, 1), [90], 1)
#guard (submit capacity afterA txA).map (·.receipts) == .ok [txA]
#guard (submit capacity afterA txConflict).map snapshot == .error .conflictingId
#guard (submit capacity afterA txRejected).map snapshot == .error .invalidOperations
#guard (submit capacity afterA txRecovery).map snapshot == .ok ((5, 2, 1), [90, 42], 2)
#guard (submit capacity afterA txEmpty).map snapshot == .ok ((6, 2, 1), [90, 71], 2)

#guard (replay capacity afterA []).map snapshot == .ok ((6, 2, 1), [90], 1)
#guard (replay capacity empty [txA, txB, txA, txEmpty, txB]).map snapshot ==
  .ok ((3, 5, 1), [90, 20, 71], 3)
#guard (replay capacity empty [txA, txB, txA, txEmpty, txB]).map (·.receipts) ==
  .ok [txA, txB, txEmpty]
#guard (replay capacity empty [txA, txA, txConflict, txRejected]).map snapshot ==
  .error ⟨2, .conflictingId⟩
#guard (replay capacity empty [txA, txA, txRejected, txConflict]).map snapshot ==
  .error ⟨2, .invalidOperations⟩
#guard (replay capacity empty [txRejected, txA]).map snapshot == .error ⟨0, .invalidOperations⟩

example (cap : Capacity) (s : Stock) (op : Op) (next : Stock)
    (hb : Bounded cap s) (h : applyOp cap s op = some next) : Bounded cap next :=
  @applyOp_preserves_bounds cap s op next hb h

example (cap : Capacity) (s : Stock) (ops : List Op) (next : Stock)
    (hb : Bounded cap s) (h : applyBatch cap s ops = some next) : Bounded cap next :=
  @applyBatch_preserves_bounds cap s ops next hb h

example (cap : Capacity) (ledger : Ledger) (txs : List Tx) (next : Ledger)
    (hb : Bounded cap ledger.stock) (h : replay cap ledger txs = .ok next) : Bounded cap next.stock :=
  @replay_preserves_bounds cap ledger txs next hb h

example (cap : Capacity) (ledger : Ledger) (tx : Tx)
    (h : ledger.receipts.find? (fun prior => prior.id == tx.id) = some tx) :
    submit cap ledger tx = .ok ledger :=
  @submit_replayed_receipt cap ledger tx h

#print axioms applyOp_preserves_bounds
#print axioms applyBatch_preserves_bounds
#print axioms replay_preserves_bounds
#print axioms submit_replayed_receipt
