"""Streamlit adapter for the shared SEC research provider."""
from datetime import datetime,timezone
import streamlit as st
from sec_core import CIK,extract_annual,_request

@st.cache_data(ttl=21600,show_spinner=False,max_entries=8)
def get_sec_annual(company):
    return extract_annual(_request(company),company),datetime.now(timezone.utc).isoformat()
