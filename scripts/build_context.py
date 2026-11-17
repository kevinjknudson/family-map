#!/usr/bin/env python3
"""Build data/context.json: historical context for the places and years in the tree.

Two kinds of statement are kept apart:
  * events[].summary        - general history, each with at least one cited source
  * links[person][].note    - what the TREE records about a person, and (only where marked
                              "may explain") a cautious suggestion. Nothing here says an ancestor
                              took part in an event unless the tree itself records it.

Run after build_data.py:   python3 scripts/build_context.py
"""
import json, os, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
people = json.load(open(os.path.join(ROOT, 'data/people.json'), encoding='utf-8'))
places = json.load(open(os.path.join(ROOT, 'data/places.json'), encoding='utf-8'))
CHECKED = '2026-11-16'


def by_name(*subs):
    return sorted(k for k, p in places.items() if any(s in p['modern_name'] for s in subs))


def by_country(c):
    return sorted(k for k, p in places.items() if p['modern_country'] == c)


def ids(*keys):
    return sorted(k for k in keys if k in places)


REGIONS = {
    'odalen': {'label': 'Odalen (Nord-Odal and Sør-Odal), Norway', 'places': by_name('Odal')},
    'kinda': {'label': 'Kisa and the neighbouring parishes, Östergötland, Sweden',
              'places': ids('kisa', 'tjarstad', 'vastraeneby', 'horn-se', 'tidersrum')},
    'sweden': {'label': 'Sweden', 'places': by_country('Sweden')},
    'spaichingen': {'label': 'Spaichingen and Hofen, south-west Germany',
                    'places': ids('spaichingen', 'hofen', 'durbheim', 'dreifaltigkeitsberg')},
    'sw_germany': {'label': 'Württemberg and Baden, south-west Germany', 'places': by_country('Germany')},
    'baden': {'label': 'Baden (villages around Karlsruhe and Pforzheim)',
              'places': ids('langensteinbach', 'spielberg', 'gobrichen', 'wossingen', 'auerbach-baden', 'ruppurr',
                            'karlsruhe', 'baden')},
    'milazzo': {'label': 'Milazzo, Sicily', 'places': ids('milazzo')},
    'sicily': {'label': 'Sicily', 'places': ids('milazzo', 'corleone', 'sicily', 'italy')},
    'ireland': {'label': 'Ireland', 'places': sorted(set(by_country('Ireland') + ids('cairncastle')))},
    'rochdale': {'label': 'Rochdale, Lancashire, England', 'places': ids('rochdale')},
    'new_england': {'label': 'Connecticut and Massachusetts', 'places': by_name('Connecticut', 'Massachusetts')},
    'western_reserve': {'label': 'the Western Reserve, north-east Ohio',
                        'places': ids('middlefield-oh', 'geauga-co-oh', 'mesopotamia-oh', 'bristolville-oh',
                                      'steuben-oh', 'greenfield-oh', 'norwalk-oh')},
    'great_lakes': {'label': 'western New York, northern Ohio and Michigan',
                    'places': sorted(set(by_name('Michigan', 'Cattaraugus', 'Chautauqua', 'Cayuga')
                                         + ids('middlefield-oh', 'geauga-co-oh')))},
    'us_east': {'label': 'the American colonies and early United States',
                'places': by_name('Connecticut', 'Massachusetts', 'New Jersey', 'Pennsylvania', 'Virginia',
                                  'North Carolina', 'New York', 'Maryland', 'Maine', 'Kentucky')},
    'old_northwest': {'label': 'Ohio, Indiana, Illinois and Michigan', 'places': by_name('Ohio', 'Indiana', 'Illinois', 'Michigan')},
    'iowa': {'label': 'Iowa', 'places': by_name('Iowa, USA')},
    'usa': {'label': 'the United States', 'places': by_country('United States')},
    'spencer_in': {'label': 'Spencer County, Indiana', 'places': ids('spencer-co-in')},
    'keokuk': {'label': 'Keokuk, Iowa', 'places': ids('keokuk-ia')},
    'omaha': {'label': 'Omaha, Nebraska', 'places': ids('omaha-ne', 'douglas-co-ne', 'elkhorn-ne')},
    'nebraska': {'label': 'Nebraska', 'places': by_name('Nebraska')},
    'republican_valley': {'label': 'the Republican River valley, south-west Nebraska',
                          'places': ids('haigler-ne', 'max-ne', 'dundy-co-ne', 'stratton-ne', 'mccook-ne',
                                        'arapahoe-ne', 'holbrook-ne', 'beavercity-ne')},
}

S = {  # sources: key -> (title, publisher, url, how the link was checked)
    'kiel': ('Treaty of Kiel', 'Encyclopaedia Britannica', 'https://www.britannica.com/event/Treaty-of-Kiel', 'opened in browser'),
    'no1814': ('Kingdom of Norway (1814)', 'Wikipedia', 'https://en.wikipedia.org/wiki/Norway_in_1814', 'found by web search'),
    'no_emig': ('Emigration from Norway, 1830-1920', 'nordics.info, Aarhus University', 'https://nordics.info/show/artikel/emigration-from-norway-1830-1920', 'found by web search'),
    'no_museum': ('The connection between Norway and North America', 'Vestnorsk utvandringssenter (West Norway Emigration Centre), Museum Hordaland', 'https://muho.no/vestnorskutvandringssenter/en/the-connection-between-norway-and-north-america', 'found by web search'),
    'cassel': ('Peter Cassel and Iowa\'s New Sweden', 'Swedish-American Historical Society', 'https://www.swedishamericanhist.org/?p=94', 'found by web search'),
    'cassel2': ('First Swedish emigrant farmer', 'Nordstjernan (Swedish-American newspaper)', 'https://nordstjernan.com/news/emigration/5276', 'found by web search'),
    'se_famine': ('Swedish famine of 1867-1869', 'Wikipedia', 'https://en.wikipedia.org/wiki/Swedish_famine_of_1867%E2%80%931869', 'found by web search'),
    'hohenberg': ('Die Grafschaft Hohenberg wird 1806 württembergisch (article in Schwäbische Heimat)', 'Württembergische Landesbibliothek Stuttgart, journal archive', 'https://journals.wlb-stuttgart.de/index.php/sh/article/download/15040/15074/29101', 'found by web search'),
    'spaich': ('Spaichingen kann 400 Jahre Marktrecht feiern', 'Schwäbische Zeitung', 'https://www.schwaebische.de/regional/tuttlingen/spaichingen/spaichingen-kann-400-jahre-marktrecht-feiern-1286440', 'found by web search'),
    'dhm': ('The Year Without a Summer: how Europe descended into climate chaos', 'Deutsches Historisches Museum, Berlin', 'https://www.dhm.de/blog/?p=399', 'found by web search'),
    'freiburg': ('Freiburg researchers publish study into emigration from Southern Germany in the 19th century', 'University of Freiburg press release (idw)', 'https://idw-online.de/en/news684853', 'found by web search'),
    'egu': ('Climate changes triggered immigration to America in the 19th century', 'European Geosciences Union press release', 'https://egu.eu/7LZAF4', 'found by web search'),
    '1848': ('Revolutions of 1848', 'Encyclopaedia Britannica', 'https://www.britannica.com/event/Revolutions-of-1848', 'opened in browser'),
    'thousand': ('Expedition of the Thousand', 'Encyclopaedia Britannica', 'https://www.britannica.com/event/Expedition-of-the-Thousand', 'opened in browser'),
    'italians': ('Italians (chapter 8 of Exploring American Identities)', 'Utah Education Network open textbook', 'https://uen.pressbooks.pub/exploringamericanidentities/chapter/italians-2/', 'found by web search'),
    'famine': ('Great Famine (Ireland)', 'Encyclopaedia Britannica', 'https://www.britannica.com/event/Great-Famine-Irish-history', 'opened in browser'),
    'rochdale': ('Rochdale Equitable Pioneers Society', 'Encyclopaedia Britannica', 'https://www.britannica.com/topic/Rochdale-Equitable-Pioneers-Society', 'opened in browser'),
    'boston': ('Siege of Boston', 'Encyclopaedia Britannica', 'https://www.britannica.com/event/Siege-of-Boston', 'opened in browser'),
    'reserve': ('Western Reserve', 'Encyclopaedia Britannica', 'https://www.britannica.com/place/Western-Reserve', 'opened in browser'),
    'erie': ('Erie Canal', 'Encyclopaedia Britannica', 'https://www.britannica.com/topic/Erie-Canal', 'opened in browser'),
    'tlincoln': ('Thomas Lincoln', 'U.S. National Park Service, Lincoln Boyhood National Memorial', 'https://www.nps.gov/people/thomas-lincoln.htm', 'found by web search'),
    'libo': ('Lincoln Boyhood Historic Resource Study, Appendix A', 'U.S. National Park Service', 'https://www.nps.gov/parkhistory/online_books/libo/hrs/appa1.htm', 'found by web search'),
    'keokuk': ('Keokuk National Cemetery', 'U.S. National Park Service, Civil War Era National Cemeteries', 'https://www.nps.gov/nr/travel/national_cemeteries/iowa/keokuk_national_cemetery.html', 'found by web search'),
    'kna': ('Kansas-Nebraska Act (1854)', 'U.S. National Archives', 'https://www.archives.gov/milestone-documents/kansas-nebraska-act', 'opened in browser'),
    'egp_omaha': ('Omaha, Nebraska', 'Encyclopedia of the Great Plains, University of Nebraska-Lincoln', 'https://plainshumanities.unl.edu/encyclopedia/doc/egp.ct.037.html', 'found by web search'),
    'homestead': ('Homestead Act (1862)', 'U.S. National Archives', 'https://www.archives.gov/milestone-documents/homestead-act', 'opened in browser'),
    'railway': ('Pacific Railway Act (1862)', 'U.S. National Archives', 'https://www.archives.gov/milestone-documents/pacific-railway-act', 'opened in browser'),
    'hoppers': ('Samuel Aughey (and the grasshopper raids)', 'History Nebraska (Nebraska State Historical Society)', 'https://history.nebraska.gov/publications/samuel-aughey', 'found by web search'),
    'hoppers2': ('Clouds of Grasshoppers in 1874', 'Nebraskaland Magazine, Nebraska Game and Parks Commission', 'https://digital.outdoornebraska.gov/nebraskaland-magazine/clouds-of-grasshoppers-in-1874', 'found by web search'),
    'stockyards': ('Livestock Exchange Building', 'U.S. National Park Service', 'https://www.nps.gov/places/livestock-exchange-building.htm', 'found by web search'),
    'dustbowl': ('Dust Bowl', 'Encyclopaedia Britannica', 'https://www.britannica.com/place/Dust-Bowl', 'opened in browser'),
    'flood1935': ('Republican River Flood of 1935', 'U.S. National Weather Service, Goodland office', 'https://www.weather.gov/gld/1935flood', 'opened in browser'),
    'revolution': ('American Revolution', 'Encyclopaedia Britannica', 'https://www.britannica.com/event/American-Revolution', 'opened in browser'),
    'nwo': ('Northwest Ordinance (1787)', 'U.S. National Archives', 'https://www.archives.gov/milestone-documents/northwest-ordinance', 'opened in browser'),
    'iowa': ('Iowa', 'Encyclopaedia Britannica', 'https://www.britannica.com/place/Iowa-state', 'opened in browser'),
    'civilwar': ('American Civil War', 'Encyclopaedia Britannica', 'https://www.britannica.com/event/American-Civil-War', 'opened in browser'),
    'de1806': ('Das verflixte Jahr 1806 (article by Casimir Bumiller)', 'Badische Landesbibliothek Karlsruhe, regional history collection', 'https://regionalia.blb-karlsruhe.de/files/22667/BLB_Bumiller_Das_verflixte_Jahr_1806.pdf', 'found by web search'),
    'ww1draft': ('World War I Draft Registration Cards', 'U.S. National Archives', 'https://www.archives.gov/research/military/ww1/draft-registration', 'opened in browser'),
}


def src(*keys):
    return [{'title': S[k][0], 'publisher': S[k][1], 'url': S[k][2], 'checked': CHECKED, 'checked_how': S[k][3]}
            for k in keys]


EVENTS = [
    dict(id='no-1814', kind='war and borders', title='Norway passes from Denmark to a union with Sweden', years=[1807, 1814],
         regions=['odalen'],
         summary='During the Napoleonic Wars Norway, then ruled from Denmark, was cut off by a British naval blockade. In '
                 'January 1814 the Treaty of Kiel made Denmark give Norway up to the King of Sweden. Norwegians wrote '
                 'their own constitution that May, and by the end of the year the country was in a union with Sweden '
                 'that lasted until 1905.', sources=src('kiel', 'no1814')),
    dict(id='no-emigration', kind='emigration', title='The first great wave of Norwegian emigration', years=[1866, 1873],
         regions=['odalen'],
         summary='Norwegians had been leaving for America in small numbers since 1825. Emigration became a mass '
                 'movement in the mid-1860s: the first big wave ran from 1866 to 1873, when about 111,000 people left.',
         sources=src('no_emig', 'no_museum')),
    dict(id='se-kisa-1845', kind='emigration', title='Peter Cassel leads the first emigrant group out of Kisa', years=[1845, 1860],
         regions=['kinda'],
         summary='In 1845 Peter Cassel, a miller and farmer from Kisa, led a group of local farm families to Iowa, where '
                 'they founded the New Sweden settlement. It was the first Swedish settlement in Iowa, and Cassel\'s '
                 'letters home started a lasting tradition of emigration from Kisa and the parishes around it.',
         sources=src('cassel', 'cassel2')),
    dict(id='se-famine', kind='famine', title='Sweden\'s last famine', years=[1867, 1869], regions=['sweden'],
         summary='Cold weather, drought and failed harvests brought famine to Sweden in 1867-1869, the last famine in '
                 'the country. It is counted among the causes of the great rush of Swedish emigration to the United '
                 'States that followed.', sources=src('se_famine')),
    dict(id='de-spaichingen-1805', kind='war and borders', title='Spaichingen under Austrian rule, then handed to Württemberg',
         years=[1690, 1806], regions=['spaichingen'],
         summary='Spaichingen belonged to the County of Hohenberg, which was sold to Austria in 1381. For more than 400 '
                 'years its people were subjects of the Habsburgs. After Napoleon defeated Austria, the Peace of '
                 'Pressburg handed Hohenberg to Württemberg, Napoleon\'s ally, and Spaichingen became the seat of a '
                 'Württemberg district in 1806. Families did not move; the border moved over them.',
         sources=src('hohenberg', 'spaich')),
    dict(id='de-1816', kind='famine', title='The "year without a summer" in south-west Germany', years=[1816, 1817],
         regions=['sw_germany'],
         summary='A volcanic eruption in Indonesia in 1815 cooled the weather across the northern hemisphere. In 1816 '
                 'the harvest failed in south-west Germany; Württemberg and Baden, already poor and worn down by the '
                 'Napoleonic wars, were hit especially hard. In Württemberg deaths outnumbered births in 1816-17, and '
                 'large numbers of people emigrated.', sources=src('dhm', 'freiburg')),
    dict(id='de-emigration', kind='emigration', title='Mass emigration from Baden and Württemberg', years=[1816, 1890],
         regions=['sw_germany'],
         summary='More than five million Germans moved to North America in the 19th century. A University of Freiburg '
                 'study of the region that is now Baden-Württemberg found emigration peaks after bad harvests in '
                 '1816-17 and 1846, and the largest wave of all between 1850 and 1855. In hard years the Baden '
                 'authorities even paid the poorest people to leave.', sources=src('freiburg', 'egu')),
    dict(id='de-1848', kind='war and borders', title='Revolution in Baden', years=[1848, 1849], regions=['baden'],
         summary='Revolts against Europe\'s monarchies spread across the German states in 1848. In Baden the uprising '
                 'was put down by the Prussian army in 1849.', sources=src('1848')),
    dict(id='it-1860', kind='war and borders', title='Garibaldi takes Sicily; the Battle of Milazzo', years=[1860, 1861],
         regions=['sicily'],
         summary='In 1860 Giuseppe Garibaldi and his volunteers landed in Sicily, then part of the Bourbon Kingdom of '
                 'the Two Sicilies. After taking Palermo they won control of almost the whole island at the Battle of '
                 'Milazzo on 20 July. A vote that October joined the south to what became the Kingdom of Italy.',
         sources=src('thousand')),
    dict(id='it-emigration', kind='emigration', title='The great emigration from southern Italy and Sicily', years=[1880, 1920],
         regions=['sicily'],
         summary='More than four million Italians entered the United States between 1880 and 1920. Most were landless '
                 'country people from the south, including Sicily, driven by poverty and the lack of work at home.',
         sources=src('italians')),
    dict(id='ie-famine', kind='famine', title='The Great Famine in Ireland', years=[1845, 1852], regions=['ireland'],
         summary='Potato blight reached Ireland in 1845 and the crop failed year after year. The Great Famine killed '
                 'great numbers of people and drove a huge emigration, much of it to North America and Britain.',
         sources=src('famine')),
    dict(id='uk-rochdale', kind='economy', title='Rochdale, a Lancashire mill town', years=[1830, 1850], regions=['rochdale'],
         summary='Rochdale was an industrial town in Lancashire. In 1844 working people there founded the Rochdale '
                 'Equitable Pioneers Society, the starting point of the modern co-operative movement.',
         sources=src('rochdale')),
    dict(id='se-1809', kind='war and borders', title='Sweden loses Finland and gains Norway', years=[1808, 1814],
         regions=['sweden'],
         summary='Sweden lost Finland to Russia in 1809. Five years later, under the Treaty of Kiel, it was partly '
                 'compensated when Denmark gave up Norway.', sources=src('kiel')),
    dict(id='de-1806', kind='war and borders', title='Württemberg and Baden side with Napoleon', years=[1805, 1813],
         regions=['sw_germany'],
         summary='After Napoleon defeated Austria at the end of 1805, his south German allies were rewarded with land '
                 'and titles: the ruler of Württemberg was crowned king on 1 January 1806, and in the same year '
                 'Württemberg, Baden and other German states left the Holy Roman Empire to join Napoleon\'s '
                 'Confederation of the Rhine.', sources=src('de1806', 'hohenberg')),
    dict(id='us-revolution', kind='war and borders', title='The American Revolution', years=[1775, 1783], regions=['us_east'],
         summary='Thirteen of Great Britain\'s North American colonies rose in revolt in 1775. The war ended with a '
                 'peace treaty in 1783, and the colonies became the United States.', sources=src('revolution')),
    dict(id='us-northwest', kind='migration', title='The land north-west of the Ohio River is opened', years=[1787, 1830],
         regions=['old_northwest'],
         summary='The Northwest Ordinance of 1787 set up a government for the United States territory north-west of the '
                 'Ohio River and laid out how its districts could become states. Settlers from the older states and '
                 'from Kentucky moved in over the following decades.', sources=src('nwo')),
    dict(id='us-iowa', kind='migration', title='Iowa becomes a state', years=[1846, 1860], regions=['iowa'],
         summary='Iowa was admitted to the Union as the 29th state on 28 December 1846, in the middle of the years when '
                 'farm families from the states to the east were pouring in.', sources=src('iowa')),
    dict(id='us-civil-war', kind='war and borders', title='The American Civil War', years=[1861, 1865], regions=['usa'],
         summary='From 1861 to 1865 the United States fought a four-year war against eleven Southern states that had '
                 'left the Union.', sources=src('civilwar')),
    dict(id='us-boston-1775', kind='war and borders', title='The Siege of Boston', years=[1775, 1776], regions=['new_england'],
         summary='After the fighting at Lexington and Concord in April 1775, New England militia surrounded the British '
                 'army in Boston. The siege lasted until the British left the city in March 1776.',
         sources=src('boston')),
    dict(id='us-western-reserve', kind='migration', title='Connecticut\'s Western Reserve in Ohio', years=[1796, 1850],
         regions=['western_reserve'],
         summary='When the states gave up their western land claims, Connecticut kept a strip of north-east Ohio, '
                 'known as the Western Reserve. A stream of Connecticut families settled there, and the district '
                 'became an extension of New England in the West.', sources=src('reserve')),
    dict(id='us-erie-canal', kind='migration', title='The Erie Canal opens the Great Lakes', years=[1825, 1860],
         regions=['great_lakes'],
         summary='The Erie Canal, built between 1817 and 1825, joined the Great Lakes to the Atlantic by way of the '
                 'Hudson River. It made it far easier for settlers from New York and New England to reach western '
                 'New York, Ohio and Michigan.', sources=src('erie')),
    dict(id='us-little-pigeon', kind='religion', title='Little Pigeon Baptist Church and the Lincolns', years=[1816, 1836],
         regions=['spencer_in'],
         summary='Little Pigeon Baptist Church in Spencer County, Indiana was organized in 1816, the year Indiana became '
                 'a state. Thomas Lincoln, father of Abraham Lincoln, helped build its meeting house and was a member '
                 'and trustee while the Lincoln family lived nearby in the 1820s.',
         sources=src('tlincoln', 'libo')),
    dict(id='us-keokuk', kind='war and borders', title='Civil War army hospitals at Keokuk', years=[1861, 1865],
         regions=['keokuk'],
         summary='During the Civil War Keokuk, Iowa, on the Mississippi, had five army hospitals that treated thousands '
                 'of sick and wounded Union soldiers brought upriver. Those who died there were buried in what became '
                 'Keokuk National Cemetery.', sources=src('keokuk')),
    dict(id='us-1854', kind='war and borders', title='Nebraska Territory and the founding of Omaha', years=[1854, 1867],
         regions=['omaha'],
         summary='The Kansas-Nebraska Act of 1854 created Nebraska Territory and opened it to settlers. Omaha was laid '
                 'out that same year by promoters from Council Bluffs, Iowa, just across the Missouri River.',
         sources=src('kna', 'egp_omaha')),
    dict(id='us-homestead', kind='economy', title='The Homestead Act', years=[1862, 1890], regions=['nebraska'],
         summary='The Homestead Act of 1862 gave 160 acres of public land to any adult head of a family who paid a '
                 'small fee and lived on the land for five years. It sped up the settlement of Nebraska and the rest '
                 'of the West.', sources=src('homestead')),
    dict(id='us-railroad', kind='economy', title='The transcontinental railroad', years=[1862, 1869], regions=['omaha'],
         summary='The Pacific Railway Act of 1862 set in motion a railroad from the Missouri River to the Pacific. The '
                 'last spike was driven in Utah on 10 May 1869, cutting a journey of months to about a week.',
         sources=src('railway')),
    dict(id='ne-grasshoppers', kind='famine', title='The grasshopper years', years=[1874, 1877], regions=['nebraska'],
         summary='Swarms of Rocky Mountain locusts struck Nebraska several times in the 1860s and 1870s. The worst raid '
                 'came on 20-22 July 1874, when crops were almost completely destroyed in some areas.',
         sources=src('hoppers', 'hoppers2')),
    dict(id='ne-stockyards', kind='economy', title='Omaha\'s stockyards and packing houses', years=[1883, 1960], regions=['omaha'],
         summary='In 1883 cattlemen and businessmen founded the Union Stockyard Company on farmland in South Omaha. '
                 'Packing plants followed, and meatpacking became the industry that South Omaha was built on.',
         sources=src('stockyards', 'egp_omaha')),
    dict(id='ne-1890s', kind='economy', title='Boom in the 1880s, hard times in the 1890s', years=[1880, 1899], regions=['nebraska'],
         summary='The 1880s brought the greatest population increase in Nebraska\'s history, and Omaha more than '
                 'tripled in size. Hard times in the 1890s brought the boom to a halt.', sources=src('egp_omaha')),
    dict(id='us-ww1-draft', kind='war and borders', title='The First World War draft', years=[1917, 1918], regions=['nebraska'],
         summary='The Selective Service Act of 18 May 1917 required men to register for the draft; registrations were '
                 'held in 1917 and 1918.', sources=src('ww1draft')),
    dict(id='us-dust-bowl', kind='famine', title='Drought and the Dust Bowl', years=[1930, 1940], regions=['nebraska'],
         summary='Catastrophic droughts struck most of the United States in the 1930s, worst in 1934-35, on top of the '
                 'Great Depression. Nebraska was one of the states most badly affected.', sources=src('dustbowl')),
    dict(id='ne-flood-1935', kind='local event', title='The Republican River flood', years=[1935, 1935],
         regions=['republican_valley'],
         summary='After heavy rain on 30 May 1935 the Republican River, normally a quiet stream, ran from bluff to '
                 'bluff through south-west Nebraska. More than 100 people died.', sources=src('flood1935')),
]

# What the tree records about particular people, next to an event. relation is one of:
#   'recorded in the tree'  - the tree itself has an entry that ties the person to this
#   'may explain'           - a cautious suggestion about a move; never a statement of fact
MANUAL = [
    ('L646-22P', 'no-emigration', 'may explain',
     'The tree gives Gilbert an immigration year of 1866 and has him marrying in Knox County, Illinois in 1871. 1866 was '
     'the first year of the first great wave of Norwegian emigration, which may explain the timing. No passenger list is '
     'attached to confirm the year.'),
    ('LHCC-S5G', 'no-emigration', 'may explain',
     'Mari is recorded as a widow at Trobraaten in Nord-Odal in 1865, and her death is recorded in the United States in '
     '1869. She seems to have left Norway in her sixties during the first emigration wave, perhaps following her son '
     'Gilbert. The tree gives no ship or arrival record.'),
    ('LVSQ-B6R', 'se-kisa-1845', 'may explain',
     'Anders Petter was born in Kisa and married in the next parish, Tjärstad, in 1845, the year Peter Cassel\'s party '
     'left Kisa. The tree dates his own immigration to Illinois between 1854 and 1858. The emigration tradition that began '
     'in his home parish may explain why the family went.'),
    ('LVSJ-2NP', 'se-kisa-1845', 'may explain',
     'Sara Maja was born in Tjärstad, next to Kisa, and is later recorded in Knox County, Illinois. See the note for her '
     'husband Anders Petter Ekstrand.'),
    ('LVSQ-YTX', 'se-kisa-1845', 'may explain',
     'Catharina was born in Kisa in 1794 and her death is recorded at Galesburg, Illinois in 1875, so she crossed the '
     'Atlantic late in life, probably with her son Anders Petter Ekstrand\'s family.'),
    ('K8S4-KC2', 'se-famine', 'may explain',
     'The tree gives John an immigration year of 1868, when he was about 16. That was in the middle of the famine years, '
     'which may explain the timing. His parents are recorded at Galesburg, Illinois by 1880.'),
    ('2WNR-3LQ', 'de-emigration', 'may explain',
     'Georg Jacob married at Langensteinbach in Baden in 1813. The tree records his immigration in 1826, and a life sketch '
     'on FamilySearch says the family came "in the spring of 1826" and settled in a German Lutheran community in '
     'Fairfield County, Ohio. The hardship that pushed so many out of Baden in those years may explain the move.'),
    ('K2Y3-1KM', 'de-emigration', 'may explain',
     'Mary Magdalene was born at Spielberg in Baden and died in Iowa. See the note for her husband Georg Jacob Hamm.'),
    ('KCYW-B36', 'de-emigration', 'recorded in the tree',
     'The tree has an "Emigration to America" entry for Rosina dated 22 March 1880: widowed four years earlier, she came '
     'by ship with five children from Bremen to New York and settled at Hooper, Nebraska "with her brothers".'),
    ('LZLS-8W8', 'de-emigration', 'may explain',
     'Margaret was born at Steinenbronn in 1866 and married in Omaha in 1883. She was probably one of the five children '
     'who came with her widowed mother Rosina in 1880 (see Rosina Catherina Basler).'),
    ('LZLS-8HJ', 'de-emigration', 'may explain',
     'Johann Nepomuk was born at Hofen near Spaichingen in 1852 and married in Omaha in 1883. The tree does not record '
     'when or why he left Württemberg.'),
    ('L6JX-G78', 'it-1860', 'recorded in the tree',
     'Antonino and Francesca married in Milazzo on 7 November 1860, a few months after the battle fought there on 20 July '
     'and just after the vote that joined Sicily to the new Italy. His birthplace is recorded as Milazzo, "Two Sicilies".'),
    ('L6JX-G78', 'it-emigration', 'recorded in the tree',
     'The tree gives Antonino an immigration year of 1891, when he was about 50, and records his death in Omaha in 1922.'),
    ('2Z4D-MTH', 'it-emigration', 'may explain',
     'Giovanni married in Italy in 1899 and is recorded at Clinton, Iowa in 1900, St. Louis in 1910 and Omaha by 1917. He '
     'moved in the peak years of emigration from Sicily; the poverty of the rural south may explain why.'),
    ('GPS9-MKT', 'it-emigration', 'may explain',
     'Leoluca was born at Corleone in 1877 and is recorded in Omaha by 1917. The tree does not record when he arrived.'),
    ('LVZ3-TG3', 'uk-rochdale', 'recorded in the tree',
     'John\'s birth is recorded at Rochdale in 1837, although both his parents were born in County Tipperary. That '
     'suggests the family had already left Ireland for the English mill towns before the famine.'),
    ('LVJ7-B93', 'ie-famine', 'may explain',
     'James was born in Tipperary in 1800, had a son born in Rochdale, England in 1837, and died at La Motte, Iowa in '
     '1861. The family was already in England before the famine; the famine years may explain the second move, to '
     'America, but the tree does not date it.'),
    ('LZ1V-57L', 'ie-famine', 'may explain',
     'Mary Catherine is recorded at Cairncastle, County Antrim in 1851 and married in Worcester, Massachusetts in 1854, so '
     'she crossed the Atlantic in the years just after the famine. This may explain her move.'),
    ('PMH9-6BF', 'ie-famine', 'may explain',
     'The tree records James\'s death in Ireland on 1 November 1847, at the height of the famine. No cause is given and no '
     'sources are attached to him, so this is only a coincidence of dates until a record is found.'),
    ('PMH9-Z2P', 'ie-famine', 'may explain',
     'The tree records Margaret\'s death at Fort Meigs, Ohio in September 1848, less than a year after her husband died in '
     'Ireland. If both entries are right she emigrated as a widow during the famine. No sources are attached to her.'),
    ('L526-44F', 'ie-famine', 'recorded in the tree',
     'John Michael was born in Dublin in 1807, but his son Michael was born in Nova Scotia in 1845, so the tree shows the '
     'family had already crossed the Atlantic by the time the famine began.'),
    ('L8RM-6R3', 'us-boston-1775', 'recorded in the tree',
     'The tree has a military service entry for Ethan from 4 May to 18 December 1775: a Connecticut regiment that marched '
     'to the camps around Boston, with Ethan posted at Roxbury during the siege. This is what the tree says; the sources '
     'attached to him were not checked one by one.'),
    ('LH84-6SJ', 'us-western-reserve', 'may explain',
     'Charles was born at Canaan, Connecticut in 1787 and died at Middlefield in Geauga County, inside the Western '
     'Reserve, in 1846. The well-worn path from Connecticut to this part of Ohio may explain why he settled there.'),
    ('GDV4-S48', 'us-little-pigeon', 'recorded in the tree',
     'The tree lists Thomas Sumner as moderator of Little Pigeon Creek Baptist Church in 1829 and as moderator and pastor '
     'from 1831 to 1836. This is the congregation Abraham Lincoln\'s father belonged to. The tree entries were not '
     'checked against the church minute book.'),
    ('24WY-Y8C', 'us-keokuk', 'recorded in the tree',
     'The tree records that Luther enlisted in the 36th Iowa Infantry in August 1862, was sent to a military hospital at '
     'Keokuk, and died there on 25 January 1863 of measles, typhoid fever and "inflammation of the brain", a week after '
     'his son was born.'),
    ('MKQG-MDF', 'us-1854', 'recorded in the tree',
     'William Nebraska Reeves was born in Omaha on 2 October 1854, the year the town was founded. A county history quoted '
     'on FamilySearch calls him the first settler\'s child born there, which may be how he came by his middle name.'),
    ('KZ14-RJH', 'us-1854', 'may explain',
     'Jesse was in Madison County, Iowa in 1850 and his son was born in Omaha in October 1854, so the family crossed the '
     'Missouri in the very first months of settlement. The opening of Nebraska Territory that year may explain the move.'),
    ('2QJD-D2H', 'us-homestead', 'may explain',
     'Byron married in Mitchell County, Iowa in 1862 and is recorded in Nebraska by 1870 and in Gosper County in 1880. Free '
     'homestead land may explain the move; no land record is attached to him in the tree.'),
    ('2Z4D-S2S', 'ne-stockyards', 'may explain',
     'Frank\'s record gives his occupation as "Laborer Butcher". Omaha\'s packing houses were the obvious place for such '
     'work, but the record does not name an employer.'),
    ('M7LK-ST4', 'us-ww1-draft', 'recorded in the tree',
     'The tree has a military draft registration entry for Harry dated 1917-1918 in Nebraska. Registration was required '
     'of men his age; it does not mean he served.'),
    ('LD89-B16', 'ne-flood-1935', 'may explain',
     'Joseph and Phoebe were living at Max in Dundy County in 1930, and Joseph is still recorded in Dundy County in 1935. '
     'The tree does not say how the flood affected them.'),
    ('K2JW-LVZ', 'us-dust-bowl', 'may explain',
     'Jessa was at Haigler in the far south-west corner of Nebraska in 1930 and in Omaha by 1935. Drought, the Depression '
     'and the 1935 flood all struck that valley in those years; any of them may explain the family\'s move to the city.'),
    ('LY2Q-C48', 'us-dust-bowl', 'may explain',
     'Mary Rose was a child at Haigler in 1930 and was living in Omaha in 1940. See the note for her mother, Jessa '
     'Elizabeth Mary Journey.'),
]


def points(p):
    out = []
    for k in ('birth', 'christening', 'death', 'burial'):
        e = p.get(k)
        if e and e.get('year') and e.get('place') and e['place'].get('place_id'):
            out.append((e['year'], e['place']['place_id']))
    for e in p['events'] + p['marriages']:
        if e.get('year') and e.get('place') and e['place'].get('place_id'):
            out.append((e['year'], e['place']['place_id']))
    return out


links = {}
manual_keys = {(a, b) for a, b, _, _ in MANUAL}
for ev in EVENTS:
    region_places = set()
    for r in ev['regions']:
        region_places |= set(REGIONS[r]['places'])
    ev['place_ids'] = sorted(region_places)
    ev['region_labels'] = [REGIONS[r]['label'] for r in ev['regions']]
    a, b = ev['years']
    for pid, p in people.items():
        ys = [y for y, pl in points(p) if pl in region_places]
        if not ys:
            continue
        lo, hi = min(ys), max(ys)
        if lo <= b and hi >= a and (pid, ev['id']) not in manual_keys:
            first = max(lo, a)
            links.setdefault(pid, []).append({
                'event': ev['id'], 'relation': 'lived through',
                'note': f"The tree places {p['name'].split()[0]} in {ev['region_labels'][0]} between {lo} and {hi}, "
                        f"which overlaps these years."})
for pid, eid, rel, note in MANUAL:
    assert pid in people, pid
    assert any(e['id'] == eid for e in EVENTS), eid
    links.setdefault(pid, []).insert(0, {'event': eid, 'relation': rel, 'note': note})

out = {'generated': datetime.date.today().isoformat(),
       'how_to_read': 'Event summaries are general history with sources. Notes on people say only what the family '
                      'tree records; "may explain" marks a suggestion, not a finding.',
       'events': EVENTS, 'links': links}
json.dump(out, open(os.path.join(ROOT, 'data/context.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
n = sum(len(v) for v in links.values())
print(len(EVENTS), 'events;', len(links), 'people linked;', n, 'links;',
      sum(1 for v in links.values() for x in v if x['relation'] != 'lived through'), 'hand-written notes')
cat = [p for p in people.values() if p['cataloged']]
print('cataloged people with no context:', len([p for p in cat if p['id'] not in links]), 'of', len(cat))
for ev in EVENTS:
    print(' ', ev['id'], sum(1 for v in links.values() for x in v if x['event'] == ev['id']))
