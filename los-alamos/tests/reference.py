#!/usr/bin/env python3
"""Independent reference implementation of Los Alamos chess.

Los Alamos chess is played on a 6x6 board with no bishops, no pawn
double-step, no en passant and no castling.  Pawns promote to queen,
rook or knight.

This file intentionally favours clarity over speed.  It is meant to be
used as a cross-check for another implementation.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from typing import Iterator, Optional

WHITE = "w"
BLACK = "b"

FILES = "abcdef"
RANKS = "123456"

# Board is stored as grid[rank][file], with rank 0 == rank 1 and file 0 == a.
START_POSITION = [
    "RNQKNR",  # rank 1
    "PPPPPP",  # rank 2
    "......",  # rank 3
    "......",  # rank 4
    "pppppp",  # rank 5
    "rnqknr",  # rank 6
]

KNIGHT_OFFSETS = (
    (-2, -1), (-2, 1), (-1, -2), (-1, 2),
    (1, -2), (1, 2), (2, -1), (2, 1),
)
KING_OFFSETS = (
    (-1, -1), (-1, 0), (-1, 1),
    (0, -1), (0, 1),
    (1, -1), (1, 0), (1, 1),
)
ORTHOGONAL_DIRS = ((-1, 0), (1, 0), (0, -1), (0, 1))
DIAGONAL_DIRS = ((-1, -1), (-1, 1), (1, -1), (1, 1))

PROMOTION_PIECES = ("Q", "R", "N")


def opposite(color: str) -> str:
    return BLACK if color == WHITE else WHITE


def piece_color(piece: str) -> str:
    return WHITE if piece.isupper() else BLACK


def piece_kind(piece: str) -> str:
    return piece.upper()


def on_board(rank: int, file: int) -> bool:
    return 0 <= rank < 6 and 0 <= file < 6


def square_name(square: tuple[int, int]) -> str:
    rank, file = square
    return FILES[file] + RANKS[rank]


@dataclass(frozen=True)
class Move:
    from_sq: tuple[int, int]
    to_sq: tuple[int, int]
    promotion: Optional[str] = None  # "Q", "R" or "N"

    def __str__(self) -> str:
        text = square_name(self.from_sq) + square_name(self.to_sq)
        if self.promotion:
            text += self.promotion.lower()
        return text


class Board:
    def __init__(self, grid: list[list[str]], turn: str = WHITE):
        self.grid = grid
        self.turn = turn

    @classmethod
    def starting_position(cls) -> "Board":
        grid = [list(row) for row in START_POSITION]
        return cls(grid, WHITE)

    def copy(self) -> "Board":
        return Board([row[:] for row in self.grid], self.turn)

    def piece_at(self, square: tuple[int, int]) -> str:
        rank, file = square
        return self.grid[rank][file]

    def find_king(self, color: str) -> Optional[tuple[int, int]]:
        king = "K" if color == WHITE else "k"
        for rank in range(6):
            for file in range(6):
                if self.grid[rank][file] == king:
                    return (rank, file)
        return None

    # ------------------------------------------------------------------
    # Attack detection
    # ------------------------------------------------------------------
    def is_attacked(self, square: tuple[int, int], by_color: str) -> bool:
        """Return True if `square` is attacked by a piece of `by_color`."""
        rank, file = square

        # Pawns attack diagonally one rank in their direction of travel.
        pawn_rank = rank - 1 if by_color == WHITE else rank + 1
        pawn = "P" if by_color == WHITE else "p"
        for df in (-1, 1):
            r, f = pawn_rank, file + df
            if on_board(r, f) and self.grid[r][f] == pawn:
                return True

        # Knights.
        knight = "N" if by_color == WHITE else "n"
        for dr, df in KNIGHT_OFFSETS:
            r, f = rank + dr, file + df
            if on_board(r, f) and self.grid[r][f] == knight:
                return True

        # Adjacent enemy king.
        king = "K" if by_color == WHITE else "k"
        for dr, df in KING_OFFSETS:
            r, f = rank + dr, file + df
            if on_board(r, f) and self.grid[r][f] == king:
                return True

        # Rooks and queens, orthogonally.
        for dr, df in ORTHOGONAL_DIRS:
            r, f = rank + dr, file + df
            while on_board(r, f):
                piece = self.grid[r][f]
                if piece != ".":
                    if piece_color(piece) == by_color and piece_kind(piece) in ("R", "Q"):
                        return True
                    break
                r += dr
                f += df

        # Queens, diagonally.  (There are no bishops in Los Alamos chess.)
        for dr, df in DIAGONAL_DIRS:
            r, f = rank + dr, file + df
            while on_board(r, f):
                piece = self.grid[r][f]
                if piece != ".":
                    if piece_color(piece) == by_color and piece_kind(piece) == "Q":
                        return True
                    break
                r += dr
                f += df

        return False

    def in_check(self, color: str) -> bool:
        king_square = self.find_king(color)
        if king_square is None:
            return False
        return self.is_attacked(king_square, opposite(color))

    # ------------------------------------------------------------------
    # Move generation
    # ------------------------------------------------------------------
    def pseudo_legal_moves(self) -> Iterator[Move]:
        for rank in range(6):
            for file in range(6):
                piece = self.grid[rank][file]
                if piece == "." or piece_color(piece) != self.turn:
                    continue

                kind = piece_kind(piece)
                from_sq = (rank, file)

                if kind == "P":
                    direction = 1 if self.turn == WHITE else -1
                    promotion_rank = 5 if self.turn == WHITE else 0

                    # Single-step forward move.  Los Alamos chess has no
                    # pawn double-step.
                    r = rank + direction
                    if on_board(r, file) and self.grid[r][file] == ".":
                        if r == promotion_rank:
                            for promotion in PROMOTION_PIECES:
                                yield Move(from_sq, (r, file), promotion)
                        else:
                            yield Move(from_sq, (r, file))

                    # Diagonal captures.
                    for df in (-1, 1):
                        r, f = rank + direction, file + df
                        if not on_board(r, f):
                            continue
                        target = self.grid[r][f]
                        if target == "." or piece_color(target) == self.turn:
                            continue
                        if r == promotion_rank:
                            for promotion in PROMOTION_PIECES:
                                yield Move(from_sq, (r, f), promotion)
                        else:
                            yield Move(from_sq, (r, f))

                elif kind == "N":
                    for dr, df in KNIGHT_OFFSETS:
                        r, f = rank + dr, file + df
                        if not on_board(r, f):
                            continue
                        target = self.grid[r][f]
                        if target == "." or piece_color(target) != self.turn:
                            yield Move(from_sq, (r, f))

                elif kind == "K":
                    for dr, df in KING_OFFSETS:
                        r, f = rank + dr, file + df
                        if not on_board(r, f):
                            continue
                        target = self.grid[r][f]
                        if target == "." or piece_color(target) != self.turn:
                            yield Move(from_sq, (r, f))

                elif kind == "R":
                    for dr, df in ORTHOGONAL_DIRS:
                        r, f = rank + dr, file + df
                        while on_board(r, f):
                            target = self.grid[r][f]
                            if target == ".":
                                yield Move(from_sq, (r, f))
                            else:
                                if piece_color(target) != self.turn:
                                    yield Move(from_sq, (r, f))
                                break
                            r += dr
                            f += df

                elif kind == "Q":
                    for dr, df in ORTHOGONAL_DIRS + DIAGONAL_DIRS:
                        r, f = rank + dr, file + df
                        while on_board(r, f):
                            target = self.grid[r][f]
                            if target == ".":
                                yield Move(from_sq, (r, f))
                            else:
                                if piece_color(target) != self.turn:
                                    yield Move(from_sq, (r, f))
                                break
                            r += dr
                            f += df

    def make_move(self, move: Move) -> "Board":
        """Return a new board with `move` played."""
        board = self.copy()
        from_rank, from_file = move.from_sq
        to_rank, to_file = move.to_sq

        piece = board.grid[from_rank][from_file]
        board.grid[from_rank][from_file] = "."

        if move.promotion:
            piece = move.promotion if self.turn == WHITE else move.promotion.lower()

        board.grid[to_rank][to_file] = piece
        board.turn = opposite(self.turn)
        return board

    def legal_moves(self) -> Iterator[Move]:
        mover = self.turn
        for move in self.pseudo_legal_moves():
            child = self.make_move(move)
            if not child.in_check(mover):
                yield move


# ----------------------------------------------------------------------
# Perft
# ----------------------------------------------------------------------
def perft(board: Board, depth: int) -> int:
    if depth < 0:
        raise ValueError("depth must be non-negative")
    if depth == 0:
        return 1

    moves = list(board.legal_moves())
    if depth == 1:
        return len(moves)

    nodes = 0
    for move in moves:
        nodes += perft(board.make_move(move), depth - 1)
    return nodes


def perft_divide(board: Board, depth: int) -> int:
    if depth < 1:
        raise ValueError("divide needs depth >= 1")

    total = 0
    moves = sorted(
        board.legal_moves(),
        key=lambda m: (m.from_sq, m.to_sq, m.promotion or ""),
    )
    for move in moves:
        count = 1 if depth == 1 else perft(board.make_move(move), depth - 1)
        total += count
        print(f"{move}: {count}")
    return total


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Los Alamos chess reference")
    subparsers = parser.add_subparsers(dest="command", required=True)

    perft_parser = subparsers.add_parser("perft", help="count legal move tree leaves")
    perft_parser.add_argument("depth", type=int)
    perft_parser.add_argument(
        "--divide",
        action="store_true",
        help="also print the count for each root move",
    )

    args = parser.parse_args(argv)
    board = Board.starting_position()

    if args.command == "perft":
        if args.divide:
            total = perft_divide(board, args.depth)
            print(f"total: {total}")
        else:
            print(perft(board, args.depth))
        return 0

    parser.error("unknown command")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
