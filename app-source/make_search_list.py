"""Chooses the funds, stocks and ETFs that the public website can search.

The public site has no server to ask Yahoo, so it searches a saved list instead. This script checks every name
below with Yahoo, keeps the ones with at least two years of monthly prices, and writes search_list.json.
The daily update (save_search_data.py) then saves fresh data for every entry on that list.
Run from this folder when the list should change:  python make_search_list.py
"""
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "fund-overlap"))
import server  # noqa: E402  the same Yahoo code the local site uses

OUTPUT = Path(__file__).with_name("search_list.json")
MIN_MONTHS = 24
WORKERS = 4
ATTEMPTS = 4


def with_retries(ask):
    """Yahoo refuses bursts of requests, so wait and ask again before giving up."""
    for attempt in range(ATTEMPTS):
        try:
            return ask()
        except Exception:
            if attempt == ATTEMPTS - 1:
                raise
            time.sleep(5 * (attempt + 1))


# UK funds are found by name, as Yahoo gives them codes such as 0P0000RU81.L. Names are spelt as Yahoo lists them.
FUND_NAMES = [
    "Fundsmith Equity I Acc", "Fundsmith Sustainable Equity I Acc", "Fidelity Index World P Acc",
    "Fidelity Index US P Acc", "Fidelity Index UK P Acc", "Fidelity Index Emerging Markets P Acc",
    "Fidelity Index Japan P Acc", "Fidelity Index Europe ex UK P Acc", "Fidelity Global Technology",
    "Fidelity Global Dividend", "Fidelity Asia", "Fidelity Special Situations", "Fidelity China Consumer",
    "Baillie Gifford American B Acc", "Baillie Gifford Positive Change", "Baillie Gifford Global Discovery",
    "Baillie Gifford Managed", "Baillie Gifford Japanese", "Baillie Gifford Pacific",
    "Vanguard LifeStrategy 20% Equity", "Vanguard LifeStrategy 40% Equity", "Vanguard LifeStrategy 60% Equity",
    "Vanguard LifeStrategy 80% Equity", "Vanguard LifeStrategy 100% Equity", "Vanguard FTSE Global All Cap Index",
    "Vanguard US Equity Index", "Vanguard FTSE Developed World ex UK Equity Index", "Vanguard FTSE UK All Share Index",
    "Vanguard Emerging Markets Stock Index", "Vanguard Global Bond Index", "Vanguard Global Small Cap Index",
    "Vanguard ESG Developed World All Cap", "Vanguard FTSE 100 Index Unit Trust",
    "HSBC FTSE All World Index", "HSBC American Index", "HSBC FTSE 100 Index", "HSBC Japan Index",
    "HSBC European Index", "L&G Global Technology Index I Acc", "L&G US Index R Acc", "L&G International Index I Acc", "L&G UK Index R Acc",
    "Janus Henderson European Sel Opps", "Royal London Global Equity Divers",
    "Lindsell Train Global Equity", "Lindsell Train UK Equity", "Rathbone Global Opportunities",
    "Artemis Global Income", "Artemis Income", "Artemis US Select", "Royal London Sustainable Leaders", "Royal London Global Equity Diversified",
    "BlackRock Gold and General", "Liontrust Special Situations", "Liontrust UK Growth",
    "Liontrust Sustainable Future Global Growth", "Ninety One Global Special Situations",
    "Ninety One Global Environment", "Jupiter India", "Jupiter European", "JPM Natural Resources",
    "JPM US Equity Income", "Schroder Global Recovery", "Schroder Income",
    "M&G Global Dividend", "M&G Optimal Income", "Man GLG Undervalued Assets", "Premier Miton US Opportunities", ]

# Shares, ETFs and investment trusts are checked by their Yahoo ticker.
TICKERS = """
AAL.L AAF.L ABF.L ADM.L AHT.L ANTO.L AUTO.L AV.L AZN.L BA.L BARC.L BATS.L BDEV.L BEZ.L BKG.L BNZL.L BP.L BRBY.L
BT-A.L CCH.L CNA.L CPG.L CRDA.L CTEC.L DCC.L DGE.L DPLM.L EDV.L ENT.L EXPN.L EZJ.L FRAS.L FRES.L GAW.L GLEN.L
GSK.L HIK.L HLMA.L HLN.L HSBA.L HSX.L HWDN.L IAG.L ICG.L IHG.L III.L IMB.L IMI.L INF.L ITRK.L JD.L KGF.L LAND.L
LGEN.L LLOY.L LMP.L LSEG.L MKS.L MNDI.L MNG.L MRO.L NG.L NWG.L NXT.L PHNX.L PRU.L PSH.L PSN.L PSON.L REL.L RIO.L
RKT.L RMV.L RR.L RTO.L SBRY.L SDR.L SGE.L SGRO.L SHEL.L SMIN.L SN.L SPX.L SSE.L STAN.L STJ.L SVT.L TSCO.L TW.L
ULVR.L UTG.L UU.L VOD.L WEIR.L WPP.L WTB.L BME.L ABDN.L ITV.L
AAPL MSFT NVDA AMZN GOOGL META TSLA BRK-B JPM V MA AVGO LLY UNH XOM JNJ WMT PG HD COST ORCL ABBV MRK CVX KO PEP
BAC NFLX CRM AMD ADBE TMO ACN MCD CSCO ABT LIN WFC DIS INTU IBM QCOM TXN CAT GE AMGN VZ PFE NOW ISRG PM UBER SPGI
GS MS RTX HON UNP LOW T NKE BKNG BLK AXP SCHW PLTR ANET PANW CRWD SNOW SHOP PYPL SBUX MDT GILD BMY CVS DE LMT BA
MMM UPS FDX COIN MU INTC AMAT LRCX KLAC ADI MRVL SMCI DELL HPQ ABNB DASH RBLX SPOT ZM TGT F GM RIVN NIO BABA PDD
BIDU TSM ASML NVO SAP SONY TM ARM DDOG NET MDB ZS TEAM WDAY ADSK FTNT MO CL KMB MDLZ GIS HSY EL ORLY AZO CMG
YUM DPZ MAR HLT CCL RCL DAL UAL LUV O AMT PLD EQIX SPG NEE DUK SO AEP C USB PNC COF ICE CME MCO MSCI KKR BX APO
ENPH FSLR VRTX REGN MRNA ZTS SYK BSX DHR IDXX HCA ELV CI
MC.PA OR.PA RMS.PA TTE.PA SAN.PA AIR.PA SU.PA BNP.PA NESN.SW ROG.SW NOVN.SW UBSG.SW SAP.DE SIE.DE ALV.DE DTE.DE
BMW.DE VOW3.DE MBG.DE ADS.DE ASML.AS INGA.AS NOVO-B.CO 7203.T 6758.T 9984.T 005930.KS 0700.HK 9988.HK BHP.AX CBA.AX
VWRP.L VWRL.L VUSA.L VUAG.L CNX1.L EQQQ.L VFEM.L EMIM.L VGOV.L IGLT.L IGLS.L SWDA.L HMWO.L XDWD.L VEVE.L CSP1.L
ISF.L VUKE.L VMID.L SGLN.L INRG.L SPYI.L V3AB.L VHYL.L VEUR.L VERX.L VJPN.L VAPX.L VNRT.L VAGP.L VAGS.L VECP.L
VUTY.L IUSA.L IWRD.L SSAC.L IUKD.L IUKP.L IWDP.L SLXX.L CORP.L SEMB.L IBTM.L IBTS.L IDTL.L INXG.L GILS.L HUKX.L
CUKX.L XNAS.L CSPX.L CNDX.L IITU.L IUIT.L WSML.L IJPN.L IEUX.L IAPD.L IHYG.L HSPX.L SPXP.L XDWT.L XDWH.L
XDEM.L EQGB.L AGGG.L PHAU.L SSLN.L SGLD.L WCLD.L ECAR.L DGTL.L RBOT.L HTWO.L IEEM.L VFEG.L VDEV.L VWRA.L
SMT.L FCIT.L ALW.L MNKS.L BNKR.L AGT.L BUT.L MWY.L LTI.L CTY.L PCT.L JGGI.L FGT.L TEM.L MRCH.L HFEL.L JAM.L
EDIN.L MYI.L BRWM.L BRGE.L JFJ.L BGFD.L BGEU.L ATT.L SSON.L HVPE.L PIN.L CLDN.L RCP.L PNL.L RICA.L CGT.L BSIF.L
TRIG.L GRID.L HICL.L INPP.L SEQI.L UKW.L NESF.L EWI.L ASL.L BRSC.L
AFL AIG ALL APD AON BDX BIIB BK CB CCI CDNS CHTR CMCSA COP CSX CTAS D DG DLTR DHI DVN EA EBAY ECL EMR EOG ETN EW
EXC FCX GD GLW GPN HAL HPE HUM ITW JCI KDP KHC KMI KR LEN LHX LULU MCK MET MMC MNST MPC MSI NOC NSC NUE NXPI OKE
OXY PAYX PCAR PGR PH PSX PSA ROP ROST SHW SLB SNPS STZ SYY TFC TJX TMUS TRV TT TTD VLO WM WELL XEL ADP ROKU HOOD
SOFI AFRM U PINS SNAP LYFT ETSY EXPE TWLO OKTA DOCU HUBS ON MCHP STX WDC KEYS GEHC MELI NU SE JD NTES INFY HDB
VOO SPY QQQ VTI VT IVV VEA VWO BND AGG TLT GLD SLV SCHD VIG VYM XLK XLF XLE XLV ARKK SMH SOXX IWM DIA VNQ IEFA
IEMG VXUS
AJB.L IGG.L PLUS.L CMCX.L QQ.L BAB.L SMDS.L DRX.L TATE.L GRG.L WOSG.L DOM.L JET2.L FGP.L HBR.L ENOG.L OCDO.L
ASOS.L BOO.L DARK.L SXS.L SPT.L RSW.L BYG.L DLN.L BLND.L BBOX.L IWG.L PAGE.L HAS.L SRP.L MGNS.L BBY.L KIE.L
MTO.L BWY.L VTY.L CRST.L TPK.L BAG.L CKN.L GNS.L HOC.L OSB.L PAG.L VANQ.L ITH.L MAB.L SAFE.L BVIC.L CCC.L
FUTR.L AO.L TRN.L INCH.L PFD.L HTG.L SHC.L GFTU.L WIZZ.L ULE.L CHG.L SGC.L
AI.PA EL.PA KER.PA CS.PA BN.PA DG.PA RI.PA SAF.PA CAP.PA ENGI.PA ORA.PA IFX.DE MUV2.DE BAS.DE BAYN.DE DB1.DE
RHM.DE DBK.DE ENR.DE ADYEN.AS PRX.AS HEIA.AS PHIA.AS ZURN.SW ABBN.SW CFR.SW LONN.SW ITX.MC SAN.MC IBE.MC BBVA.MC
ENEL.MI ISP.MI UCG.MI RACE.MI ENI.MI VOLV-B.ST ATCO-A.ST ERIC-B.ST EQNR.OL NESTE.HE NOKIA.HE DSV.CO ORSTED.CO
MAERSK-B.CO
6861.T 8035.T 9432.T 6501.T 7974.T 8306.T 000660.KS 2330.TW 1299.HK 0005.HK 3690.HK 1810.HK RELIANCE.NS TCS.NS
INFY.NS HDFCBANK.NS CSL.AX NAB.AX WBC.AX RY.TO TD.TO SHOP.TO ENB.TO CNR.TO VALE PBR
IDVY.L XLKS.L XLFS.L IUES.L IUHC.L IUFS.L ISPY.L LOCK.L BATG.L NUCL.L URNM.L COPX.L GDX.L GDXJ.L JEGP.L VUKG.L
XMWO.L XDEW.L XDEQ.L IWFQ.L IWFV.L IWFM.L MVOL.L SPY4.L IUSP.L IUKP.L CYBP.L ROBO.L ECOM.L QDVE.L IDWP.L
EMVL.L EIMI.L INFR.L IDJV.L IUSE.L VWRD.L VUCP.L VEMT.L VETY.L VGUK.L IBTA.L IGLO.L ITPS.L INXG.L UC44.L SPGP.L
""".split() + """
AOS A AKAM ALB ARE ALGN ALLE LNT GOOG AMCR AEE AWK AMP AME APH APA APP APTV ACGL ADM ARES AJG AIZ ATO AVY AXON BKR
BALL BAX BBY XYZ BE BNY BR BRO BF-B BG BXP CHRW CPT CAH CARR CVNA CASY CBOE CBRE CDW COR CNC CNP CF CRL CHD CIEN
CINF CFG CLX CMS CTSH COHR FIX ED CEG COO CPRT CPAY CSGP CRH CMI DRI DVA DECK DXCM FANG DLR DOV DOW DTE DD ECHO
EIX EME ETR EQT EFX ERIE ESS EG EVRG P ES EXE EXPD EXR FFIV FDS FICO FAST FRT FDXF FERG FIS FITB FE FISV FLEX FTV
FOXA FOX BEN GRMN IT GEV GEN GNRC GPC GL GDDY HIG HAS DOC HSIC HONA HRL HST HWM HUBB HBAN HII IEX ILMN INCY IR
PODD IBKR IFF IP IVZ INVH IQV IRM JBHT JBL JKHY J KEY KIM LH LVS LDOS LII LYV L LITE LYB MTB MRSH MLM MAS MKC MTD
MGM MAA MPWR MOS NDAQ NTAP NEM NWSA NWS NI NDSN NTRS NCLH NRG NVR ODFL OMC OTIS PKG PNR PCG PNW PPG PPL PFG PRU
PTC PEG PHM Q PWR DGX RL RJF RDDT REG RF RSG RMD RVTY RKT ROK ROL SNDK SBAC SRE SN SKYD SWKS SJM SW SNA SOLV SWK
STT STLD STE SYF TROW TTWO TPR TRGP TEL TDY TER TPL TXT TKO TSCO TDG TRMB TYL TSN UDR ULTA URI UHS VEEV VTR VLTO
VRSN VRSK VRT VTRS VICI VST VMRK VMC VYLR WRB GWW WAB WAT WEC WST WY WSM WMB WTW WYNN XYL ZBRA ZBH BTRW.L CCEP.L
INVP.L BGEO.L MTLN.L SDLF.L 3IN.L FOUR.L AAS.L AEP.L ALFA.L AMRQ.L APN.L ASHM.L AIE.L ASC.L ATYM.L ATG.L AVON.L
USA.L BCG.L BHMG.L BPCR.L BMY.L BOY.L BREE.L BPT.L BYIT.L CWR.L CSN.L CBG.L COA.L CORD.L COST.L CWK.L CURY.L
CVSG.L DSCV.L DOCS.L DNLM.L ELM.L ENQ.L ESCT.L EWG.L FCSS.L FEML.L FEV.L FSV.L FGEN.L FSG.L FCH.L GFRD.L GAMA.L
GCP.L GEN.L DATA.L GSCT.L GDWN.L GRI.L GPE.L GNC.L HFD.L HMSO.L HANA.L HTWS.L HSL.L HRI.L HGT.L HILS.L HFG.L
BOWL.L ICGT.L IHP.L IAD.L IGET.L IPO.L JMAT.L JSG.L JCH.L JEMI.L JMGI.L JEDT.L JEGI.L JUP.L KNOS.L KLR.L LRE.L
LWDB.L EMG.L MEGP.L MRC.L MNO.L MTRO.L GROW.L MONY.L MOON.L MGAM.L MUT.L NCC.L NBPE.L N91.L NAIT.L NAS.L OCI.L
OXB.L OXIG.L ONT.L PHI.L PAF.L PINT.L PEY.L PPET.L PNN.L PETS.L PTEC.L PCGH.L POLN.L PPH.L PHP.L PRN.L QLT.L RNK.L
RPI.L RAT.L RHIM.L ROSE.L ROR.L RS1.L RTW.L SAGA.L SVS.L MNTN.L ATR.L SDP.L SOI.L SAIN.L SEIT.L SSIT.L SHAW.L
SRE.L SCT.L SSPG.L SUPR.L SYNC.L THRL.L TBCG.L TEP.L TMPL.L THG.L TCAP.L TRY.L TRST.L TFIF.L UEM.L VSVS.L VCT.L
VEIL.L VOF.L VLX.L FAN.L JDW.L SMWH.L WIX.L WKP.L WWH.L XPP.L XPS.L YNGA.L ZIG.L
""".split()   # every S&P 500, FTSE 100 and FTSE 250 company not listed above


def months(symbol):
    try:
        return len(with_retries(lambda: server.security_data(symbol)).get("monthly_gbp") or [])
    except Exception:
        return 0


def check_ticker(ticker):
    """Yahoo's own entry for this exact ticker, if it has enough prices."""
    try:
        matches = [result for result in with_retries(lambda: server.search_securities(ticker)) if result["symbol"].upper() == ticker.upper()]
    except Exception:
        return None
    if not matches:
        return None
    return matches[0] if months(ticker) >= MIN_MONTHS else None


def check_fund(name):
    """The first London fund Yahoo finds whose name starts like the one asked for."""
    first_words = " ".join(name.lower().replace("&", "and").split()[:2])
    try:
        results = with_retries(lambda: server.search_securities(name))
    except Exception:
        return None
    for result in results:
        found = result["name"].lower().replace("&", "and")
        if result["type"].lower() == "fund" and result["exchange"] == "London" and found.startswith(first_words):
            return result if months(result["symbol"]) >= MIN_MONTHS else None
    return None


def main():
    # Entries already on the list stay; only names not yet found are checked again.
    kept = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else []
    known = {entry["symbol"] for entry in kept}
    jobs = [(check_fund, name) for name in FUND_NAMES] + [(check_ticker, t) for t in dict.fromkeys(TICKERS) if t not in known]
    with ThreadPoolExecutor(WORKERS) as pool:
        found = list(pool.map(lambda job: job[0](job[1]), jobs))
    chosen, seen, skipped = list(kept), set(known), []
    for (_, asked), result in zip(jobs, found):
        if result and result["symbol"] not in seen:
            seen.add(result["symbol"])
            chosen.append({key: result[key] for key in ("symbol", "name", "type", "exchange")})
        elif not result and not any(asked.lower().split()[0] in entry["name"].lower() for entry in kept if entry["type"] == "Fund"):
            skipped.append(asked)
    OUTPUT.write_text(json.dumps(chosen, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(chosen)} kept, {len(skipped)} skipped:\n" + ", ".join(skipped))


if __name__ == "__main__":
    main()
