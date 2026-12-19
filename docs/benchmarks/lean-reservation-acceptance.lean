import Test1

open Test1.Reservations

#guard step 9 4 (.reserve 5) == some 9
#guard step 9 4 (.reserve 6) == none
#guard step 9 4 (.release 5) == none
#guard step 9 4 (.release 4) == some 0
#guard step 0 0 (.reserve 0) == some 0
#guard step 9 10 (.release 2) == none

#guard replay 9 5 [] == some 5
#guard replay 9 10 [] == none
#guard replay 0 0 [.reserve 0, .release 0] == some 0
#guard replay 9 5 [.release 4, .reserve 7, .release 2] == some 6
#guard replay 9 5 [.reserve 7, .release 4] == none
#guard replay 9 5 [.release 4, .reserve 7] == some 8
#guard replay 9 1 [.release 2, .reserve 8] == none

example (capacity reserved final : Nat) (event : Event)
    (h : step capacity reserved event = some final) : final ≤ capacity :=
  @step_preserves_capacity capacity reserved final event h

example (capacity reserved final : Nat) (events : List Event)
    (h : replay capacity reserved events = some final) : final ≤ capacity :=
  @replay_preserves_capacity capacity reserved final events h

#print axioms step_preserves_capacity
#print axioms replay_preserves_capacity
