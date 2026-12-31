"""Active share (Cremers and Petajisto, 2009): the part of a fund's money held differently from its index.

Only each fund's 10 largest holdings are published for free, so the true figure cannot be pinned down. These
functions give the range it must lie in.
"""
import numpy as np

CLOSET_INDEX_LINE = 0.6   # below 60%: closet indexing in Cremers and Petajisto (2009)


def shared_weight(fund_weights, index_weights):
    """Money held in the same companies, counting the smaller of the two weights. Series indexed by ISIN."""
    shared = fund_weights.index.intersection(index_weights.index)
    return np.minimum(fund_weights[shared], index_weights[shared]).sum()


def active_share_range(fund_weights, index_weights):
    """The least and most the active share can be, given only the published top holdings of each.

    At most: nothing outside the two lists is shared. At least: everything outside them is shared as much as the
    lists allow. A fund holding missing from the index's list is at most the index's smallest listed weight there,
    and the other way round; the unlisted remainders can overlap by the smaller of the two.
    """
    shared = shared_weight(fund_weights, index_weights)
    fund_only = fund_weights[~fund_weights.index.isin(index_weights.index)]
    index_only = index_weights[~index_weights.index.isin(fund_weights.index)]
    extra = (np.minimum(fund_only, index_weights.min()).sum()
             + np.minimum(index_only, fund_weights.min()).sum()
             + min(max(1 - fund_weights.sum(), 0), max(1 - index_weights.sum(), 0)))
    most = max(0.0, 1 - shared)
    least = max(0.0, 1 - min(1.0, shared + extra))
    return least, most


def fee_per_unit_active_share(fund_fee, tracker_fee, active_share):
    """The fee above a tracker divided by active share: what each 100% of difference from the index costs."""
    return (fund_fee - tracker_fee) / active_share if active_share > 0 else np.nan
