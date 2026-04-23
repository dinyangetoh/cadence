from __future__ import annotations

from graph.companion_tools import (
    book_mutation_heuristic,
    explicit_commitment_request,
    primary_intent_suggests_book_tools,
)


def test_explicit_commitment_request_positive():
    assert explicit_commitment_request("Please add a commitment: call Marcus tomorrow")


def test_explicit_commitment_request_negative():
    assert not explicit_commitment_request("How is my book looking")


def test_book_mutation_heuristic_update_books():
    assert book_mutation_heuristic("update the books on Grace to healthy")


def test_book_mutation_heuristic_risk():
    assert book_mutation_heuristic("set risk to green for Folake")


def test_primary_intent_suggests_book_tools():
    assert primary_intent_suggests_book_tools({"primaryIntent": "update_books"})
    assert not primary_intent_suggests_book_tools({"primaryIntent": "chat"})
    assert not primary_intent_suggests_book_tools(None)
